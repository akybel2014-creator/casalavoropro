import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { bindRuntimeEnv, getNeonConnectionString } from "../../server/env.ts";
import {
  NEON_QUERY_TIMEOUT_MS,
  executeWithTimeout,
  normalizeNeonConnectionString,
} from "../../server/neon-core.ts";

const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";

interface R2HttpMetadata {
  contentType?: string;
  contentDisposition?: string;
  cacheControl?: string;
}

interface R2ObjectLike {
  key: string;
  size: number;
  etag?: string;
  httpEtag?: string;
  httpMetadata?: R2HttpMetadata;
  body?: ReadableStream<Uint8Array> | null;
}

interface R2GetOptions {
  onlyIf?: {
    etagDoesNotMatch?: string;
  };
}

interface R2BucketBinding {
  get(key: string, options?: R2GetOptions): Promise<R2ObjectLike | null>;
  head(key: string): Promise<R2ObjectLike | null>;
}

interface MediaEnv {
  MEDIA_BUCKET?: R2BucketBinding;
  MEDIA_PUBLIC_URL?: string;
  [key: string]: unknown;
}

interface MediaPagesContext {
  request: Request;
  env: MediaEnv;
  params?: {
    path?: string | string[];
  };
}

const EXT_TO_MIME: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
};

function inferMimeType(key: string, fallback = "image/webp"): string {
  const ext = String(key || "").split(".").pop()?.trim().toLowerCase() || "";
  return EXT_TO_MIME[ext] || fallback;
}

function formatQuotedEtag(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const unquoted = trimmed.replace(/^W\//i, "").trim().replace(/^"+|"+$/g, "");
  return unquoted ? `"${unquoted}"` : "";
}

function matchesIfNoneMatch(ifNoneMatchHeader: string | null, currentEtag: string): boolean {
  const headerVal = String(ifNoneMatchHeader || "").trim();
  if (!headerVal || !currentEtag) return false;
  if (headerVal === "*") return true;
  const target = formatQuotedEtag(currentEtag);
  if (!target) return false;
  return headerVal
    .split(",")
    .map((entry) => formatQuotedEtag(entry))
    .some((candidate) => candidate !== "" && candidate === target);
}

function normalizeRequestedMediaKey(context: MediaPagesContext): string {
  const rawParam = context.params?.path;
  let joined = "";
  if (Array.isArray(rawParam)) {
    joined = rawParam.join("/");
  } else if (typeof rawParam === "string") {
    joined = rawParam;
  } else {
    const pathname = new URL(context.request.url).pathname;
    joined = pathname.startsWith("/media/") ? pathname.slice("/media/".length) : pathname;
  }

  let decoded = joined;
  try {
    decoded = decodeURIComponent(joined);
  } catch {
    decoded = joined;
  }

  let clean = String(decoded || "").trim().replace(/^\/+/, "");
  if (clean.startsWith("media/")) clean = clean.slice("media/".length);
  if (clean.startsWith("api/files/")) clean = clean.slice("api/files/".length);
  clean = clean.replace(/^\/+/, "");

  if (
    !clean ||
    clean.includes("\0") ||
    clean.includes("\\") ||
    clean.split("/").some((segment) => segment === ".." || segment === ".")
  ) {
    return "";
  }
  return clean;
}

function resolvePublicMediaBase(env?: MediaEnv): string {
  const raw = String(env?.MEDIA_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
    }
  } catch {
    return "";
  }
  return "";
}

function buildNotModifiedResponse(etag: string): Response {
  const headers = new Headers();
  headers.set("Cache-Control", MEDIA_CACHE_CONTROL);
  headers.set("ETag", formatQuotedEtag(etag) || etag);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Vary", "Accept-Encoding");
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(null, { status: 304, headers });
}

function buildJsonError(detail: string, status: number): Response {
  return new Response(JSON.stringify({ detail }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function computeBytesEtag(bytes: Uint8Array): string {
  const hex = crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 32);
  return `"${hex}"`;
}

async function queryNeonBlobFallback(key: string): Promise<{
  contentType: string;
  dataBase64: string;
  isPublic: boolean;
  r2Etag: string;
} | null> {
  const rawConn = getNeonConnectionString();
  if (!/^postgres(?:ql)?:\/\//i.test(rawConn)) return null;
  const conn = normalizeNeonConnectionString(rawConn, true);
  const sql = neon(conn, { fullResults: true });

  const runSelect = async (withR2Columns: boolean) => {
    const queryText = withR2Columns
      ? `SELECT path, content_type, data_base64, is_public, r2_etag
         FROM file_blobs
         WHERE (path = $1 OR r2_key = $1)
           AND COALESCE(is_deleted, FALSE) = FALSE
         LIMIT 1`
      : `SELECT path, content_type, data_base64, is_public
         FROM file_blobs
         WHERE path = $1
           AND COALESCE(is_deleted, FALSE) = FALSE
         LIMIT 1`;
    return executeWithTimeout<{ rows: any[] }>(
      (signal) =>
        sql.query(queryText, [key], signal ? { fetchOptions: { signal } } : undefined),
      NEON_QUERY_TIMEOUT_MS,
      "Edge media neon fallback"
    );
  };

  let res: { rows: any[] };
  try {
    res = await runSelect(true);
  } catch (err: any) {
    if (String(err?.code || "") === "42703") {
      res = await runSelect(false);
    } else {
      throw err;
    }
  }

  const row = res.rows?.[0];
  if (!row || !row.data_base64) return null;
  return {
    contentType: String(row.content_type || inferMimeType(key)),
    dataBase64: String(row.data_base64),
    isPublic: row.is_public !== false,
    r2Etag: String(row.r2_etag || ""),
  };
}

export async function onRequest(context: MediaPagesContext): Promise<Response> {
  bindRuntimeEnv(context.env);
  const req = context.request;
  const method = req.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Max-Age": "86400",
      },
    });
  }

  if (method !== "GET" && method !== "HEAD") {
    return buildJsonError("Metodo non consentito", 405);
  }

  const key = normalizeRequestedMediaKey(context);
  if (!key) {
    return buildJsonError("Risorsa media non trovata", 404);
  }

  const ifNoneMatch = req.headers.get("if-none-match");
  const publicBase = resolvePublicMediaBase(context.env);
  const bucket = context.env?.MEDIA_BUCKET;

  if (bucket) {
    try {
      const r2Object =
        method === "HEAD" ? await bucket.head(key) : await bucket.get(key);

      if (r2Object) {
        const rawEtag = r2Object.httpEtag || r2Object.etag || "";
        const etag = formatQuotedEtag(rawEtag);

        if (etag && matchesIfNoneMatch(ifNoneMatch, etag)) {
          return buildNotModifiedResponse(etag);
        }

        const headers = new Headers();
        headers.set(
          "Content-Type",
          r2Object.httpMetadata?.contentType || inferMimeType(key)
        );
        headers.set("Cache-Control", MEDIA_CACHE_CONTROL);
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Accept-Ranges", "bytes");
        headers.set("Vary", "Accept-Encoding");
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("X-Media-Source", "r2-binding");
        if (publicBase) {
          headers.set("X-Media-Public-Url", `${publicBase}/${key}`);
        }
        if (etag) {
          headers.set("ETag", etag);
        }
        if (typeof r2Object.size === "number" && r2Object.size >= 0) {
          headers.set("Content-Length", String(r2Object.size));
        }

        return new Response(method === "HEAD" ? null : r2Object.body ?? null, {
          status: 200,
          headers,
        });
      }
    } catch {
      // Prosegue verso il fallback Neon in caso di errore temporaneo del binding R2
    }
  }

  try {
    const fallback = await queryNeonBlobFallback(key);
    if (!fallback) {
      return buildJsonError("Risorsa media non trovata", 404);
    }
    if (!fallback.isPublic) {
      return buildJsonError("Accesso non autorizzato a questo file protetto", 403);
    }

    const bytes = base64ToUint8Array(fallback.dataBase64);
    const etag = formatQuotedEtag(fallback.r2Etag) || computeBytesEtag(bytes);
    if (matchesIfNoneMatch(ifNoneMatch, etag)) {
      return buildNotModifiedResponse(etag);
    }

    const headers = new Headers();
    headers.set("Content-Type", fallback.contentType || inferMimeType(key));
    headers.set("Cache-Control", MEDIA_CACHE_CONTROL);
    headers.set("ETag", etag);
    headers.set("Content-Length", String(bytes.byteLength));
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Accept-Ranges", "bytes");
    headers.set("Vary", "Accept-Encoding");
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("X-Media-Source", "neon-fallback");
    if (publicBase) {
      headers.set("X-Media-Public-Url", `${publicBase}/${key}`);
    }

    return new Response(method === "HEAD" ? null : (bytes as unknown as BodyInit), {
      status: 200,
      headers,
    });
  } catch {
    return buildJsonError("Errore nel recupero della risorsa media", 500);
  }
}
