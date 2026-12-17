import crypto from "node:crypto";
import type { Request, Response } from "express";
import type { S3Client as S3ClientType } from "@aws-sdk/client-s3";
import { neon } from "@neondatabase/serverless";
import { getNeonConnectionString } from "./env.ts";
import {
  isNeonConfiguredCore,
  newUuidOrHex,
  normalizeNeonConnectionString,
} from "./neon-core.ts";

export type MediaQueryFn = (
  sqlText: string,
  params?: any[]
) => Promise<{ rows: any[] }>;

async function loadS3Sdk(): Promise<typeof import("@aws-sdk/client-s3")> {
  const dynamicImport = new Function("spec", "return import(spec)") as (
    spec: string
  ) => Promise<typeof import("@aws-sdk/client-s3")>;
  return dynamicImport("@aws-sdk/client-s3");
}

async function defaultNeonMediaQuery(
  sqlText: string,
  params: any[] = []
): Promise<{ rows: any[] }> {
  const rawConn = getNeonConnectionString();
  if (!/^postgres(?:ql)?:\/\//i.test(rawConn)) {
    throw new Error("Database Neon non configurato.");
  }
  const conn = normalizeNeonConnectionString(rawConn, true);
  const sql = neon(conn, { fullResults: true });
  return (await sql.query(sqlText, params)) as { rows: any[] };
}

export const MEDIA_KEY_PREFIX = "casalavoripro";
export const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";
export const PRIVATE_MEDIA_CACHE_CONTROL = "private, no-cache";

export interface MediaR2Config {
  accountId: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

export interface StoredMediaResult {
  key: string;
  proxyPath: string;
  publicUrl: string;
  etag: string;
  sizeBytes: number;
  contentType: string;
  isPublic: boolean;
  storageProvider: "r2" | "neon_blob";
}

export interface ResolvedMediaAsset {
  key: string;
  buffer: Buffer | null;
  contentType: string;
  etag: string;
  contentLength: number;
  isPublic: boolean;
  source: "r2" | "neon_fallback";
}

const MIME_TO_EXT: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};

const EXT_TO_MIME: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
};

function readRuntimeString(
  key: string,
  envOverride?: Record<string, unknown> | null
): string {
  const fromOverride = envOverride?.[key];
  if (typeof fromOverride === "string" && fromOverride.trim()) {
    return fromOverride.trim();
  }
  const fromProcess =
    typeof process !== "undefined" ? process.env?.[key] : undefined;
  return typeof fromProcess === "string" ? fromProcess.trim() : "";
}

export function getMediaR2Config(
  envOverride?: Record<string, unknown> | null
): MediaR2Config {
  const accountId = readRuntimeString("R2_ACCOUNT_ID", envOverride);
  const explicitEndpoint = readRuntimeString("R2_ENDPOINT", envOverride).replace(
    /\/+$/,
    ""
  );
  const endpoint =
    explicitEndpoint ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");
  const accessKeyId = readRuntimeString("R2_ACCESS_KEY_ID", envOverride);
  const secretAccessKey = readRuntimeString("R2_SECRET_ACCESS_KEY", envOverride);
  const bucketName =
    readRuntimeString("R2_BUCKET", envOverride) ||
    readRuntimeString("R2_BUCKET_NAME", envOverride) ||
    "casalavoropro-media";
  const rawPublicUrl = readRuntimeString("MEDIA_PUBLIC_URL", envOverride).replace(
    /\/+$/,
    ""
  );
  let publicUrl = "";
  if (rawPublicUrl) {
    try {
      const parsed = new URL(rawPublicUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        publicUrl = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
      }
    } catch {
      publicUrl = "";
    }
  }
  return {
    accountId,
    endpoint,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
  };
}

export function isR2S3Configured(
  envOverride?: Record<string, unknown> | null
): boolean {
  const cfg = getMediaR2Config(envOverride);
  return Boolean(
    cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName
  );
}

let cachedClientKey = "";
let cachedS3Client: S3ClientType | null = null;

export async function getR2S3Client(
  envOverride?: Record<string, unknown> | null
): Promise<S3ClientType | null> {
  const cfg = getMediaR2Config(envOverride);
  if (!cfg.endpoint || !cfg.accessKeyId || !cfg.secretAccessKey) {
    return null;
  }
  const cacheKey = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.secretAccessKey}`;
  if (cachedS3Client && cachedClientKey === cacheKey) {
    return cachedS3Client;
  }
  const { S3Client } = await loadS3Sdk();
  cachedS3Client = new S3Client({
    region: "auto",
    endpoint: cfg.endpoint,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    forcePathStyle: true,
  });
  cachedClientKey = cacheKey;
  return cachedS3Client;
}

export function normalizeMediaKey(
  rawInput: string,
  envOverride?: Record<string, unknown> | null
): string {
  let clean = String(rawInput || "").trim();
  if (!clean) return "";

  const cfg = getMediaR2Config(envOverride);
  if (cfg.publicUrl && clean.startsWith(cfg.publicUrl)) {
    clean = clean.slice(cfg.publicUrl.length);
  } else if (/^https?:\/\//i.test(clean)) {
    try {
      clean = new URL(clean).pathname;
    } catch {
      return "";
    }
  }

  clean = clean.split("?")[0].split("#")[0];
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // Mantiene la stringa originale se la decodifica fallisce
  }
  clean = clean.replace(/^\/+/, "");
  if (clean.startsWith("media/")) {
    clean = clean.slice("media/".length);
  } else if (clean.startsWith("api/files/")) {
    clean = clean.slice("api/files/".length);
  }
  clean = clean.replace(/^\/+/, "");

  if (
    !clean ||
    clean.includes("\0") ||
    clean.includes("\\") ||
    clean.split("/").some((seg) => seg === ".." || seg === ".")
  ) {
    return "";
  }
  return clean;
}

export function buildMediaProxyPath(rawKey: string): string {
  const key = normalizeMediaKey(rawKey);
  if (!key) return "";
  return `/media/${key}`;
}

export function buildPublicMediaUrl(
  rawKey: string,
  envOverride?: Record<string, unknown> | null
): string {
  const cfg = getMediaR2Config(envOverride);
  const key = normalizeMediaKey(rawKey, envOverride);
  if (!key) return "";
  if (cfg.publicUrl) {
    return `${cfg.publicUrl}/${key}`;
  }
  return `/media/${key}`;
}

export function inferContentTypeFromKey(key: string, fallback = "image/webp"): string {
  const ext = String(key || "").split(".").pop()?.trim().toLowerCase() || "";
  return EXT_TO_MIME[ext] || fallback;
}

export function formatQuotedEtag(rawEtag: string): string {
  const trimmed = String(rawEtag || "").trim();
  if (!trimmed) return "";
  const withoutWeak = trimmed.replace(/^W\//i, "").trim();
  const unquoted = withoutWeak.replace(/^"+|"+$/g, "");
  if (!unquoted) return "";
  return `"${unquoted}"`;
}

export function computeBufferEtag(data: Uint8Array | Buffer): string {
  const digest = crypto.createHash("sha256").update(data).digest("hex").slice(0, 32);
  return `"${digest}"`;
}

export function matchesIfNoneMatch(
  ifNoneMatchHeader: string | null | undefined,
  currentEtag: string
): boolean {
  const rawHeader = String(ifNoneMatchHeader || "").trim();
  if (!rawHeader || !currentEtag) return false;
  if (rawHeader === "*") return true;
  const targetNormalized = formatQuotedEtag(currentEtag);
  if (!targetNormalized) return false;
  const candidates = rawHeader.split(",").map((part) => formatQuotedEtag(part));
  return candidates.some((c) => c !== "" && c === targetNormalized);
}

export function buildMediaResponseHeaders({
  contentType,
  etag,
  isPublic = true,
  contentLength,
  source,
}: {
  contentType: string;
  etag?: string;
  isPublic?: boolean;
  contentLength?: number;
  source?: "r2" | "neon_fallback";
}): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": contentType || "image/webp",
    "Cache-Control": isPublic ? MEDIA_CACHE_CONTROL : PRIVATE_MEDIA_CACHE_CONTROL,
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    Vary: "Accept-Encoding",
  };
  const formattedEtag = etag ? formatQuotedEtag(etag) : "";
  if (formattedEtag) {
    headers["ETag"] = formattedEtag;
  }
  if (typeof contentLength === "number" && Number.isFinite(contentLength) && contentLength >= 0) {
    headers["Content-Length"] = String(contentLength);
  }
  if (source) {
    headers["X-Media-Source"] = source;
  }
  return headers;
}

export async function putMediaObjectR2(
  {
    key,
    body,
    contentType,
    filename,
    isPublic = true,
  }: {
    key: string;
    body: Buffer | Uint8Array;
    contentType: string;
    filename?: string;
    isPublic?: boolean;
  },
  envOverride?: Record<string, unknown> | null
): Promise<{ key: string; etag: string; publicUrl: string; sizeBytes: number } | null> {
  const client = await getR2S3Client(envOverride);
  if (!client) return null;
  const { PutObjectCommand } = await loadS3Sdk();
  const cfg = getMediaR2Config(envOverride);
  const cleanKey = normalizeMediaKey(key, envOverride);
  if (!cleanKey) {
    throw new Error("Chiave R2 non valida per il caricamento media.");
  }

  const out = await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucketName,
      Key: cleanKey,
      Body: body,
      ContentType: contentType || inferContentTypeFromKey(cleanKey),
      CacheControl: isPublic ? MEDIA_CACHE_CONTROL : PRIVATE_MEDIA_CACHE_CONTROL,
      Metadata: filename ? { filename: String(filename).slice(0, 200) } : undefined,
    })
  );

  const etag = formatQuotedEtag(out.ETag || "") || computeBufferEtag(body);
  return {
    key: cleanKey,
    etag,
    publicUrl: buildPublicMediaUrl(cleanKey, envOverride),
    sizeBytes: body.byteLength,
  };
}

export async function getMediaObjectR2(
  rawKey: string,
  { headOnly = false }: { headOnly?: boolean } = {},
  envOverride?: Record<string, unknown> | null
): Promise<ResolvedMediaAsset | null> {
  const client = await getR2S3Client(envOverride);
  const cleanKey = normalizeMediaKey(rawKey, envOverride);
  if (!client || !cleanKey) return null;
  const { GetObjectCommand, HeadObjectCommand } = await loadS3Sdk();
  const cfg = getMediaR2Config(envOverride);

  try {
    if (headOnly) {
      const head = await client.send(
        new HeadObjectCommand({
          Bucket: cfg.bucketName,
          Key: cleanKey,
        })
      );
      const etag = formatQuotedEtag(head.ETag || "");
      return {
        key: cleanKey,
        buffer: null,
        contentType: head.ContentType || inferContentTypeFromKey(cleanKey),
        etag,
        contentLength: Number(head.ContentLength || 0),
        isPublic: !String(head.CacheControl || "").includes("private"),
        source: "r2",
      };
    }

    const res = await client.send(
      new GetObjectCommand({
        Bucket: cfg.bucketName,
        Key: cleanKey,
      })
    );
    const bodyBytes = res.Body ? await res.Body.transformToByteArray() : new Uint8Array(0);
    const buf = Buffer.from(bodyBytes);
    const etag = formatQuotedEtag(res.ETag || "") || computeBufferEtag(buf);
    return {
      key: cleanKey,
      buffer: buf,
      contentType: res.ContentType || inferContentTypeFromKey(cleanKey),
      etag,
      contentLength: buf.byteLength,
      isPublic: !String(res.CacheControl || "").includes("private"),
      source: "r2",
    };
  } catch (err: any) {
    const status = Number(err?.$metadata?.httpStatusCode || 0);
    const name = String(err?.name || "");
    if (status === 404 || name === "NoSuchKey" || name === "NotFound") {
      return null;
    }
    throw err;
  }
}

export async function storeMediaBlobWithR2(
  {
    ownerId,
    prefix,
    bytes,
    contentType,
    filename,
    isPublic = true,
  }: {
    ownerId: string;
    prefix: string;
    bytes: Buffer | Uint8Array;
    contentType: string;
    filename?: string;
    isPublic?: boolean;
  },
  envOverride?: Record<string, unknown> | null,
  queryFn?: MediaQueryFn | null
): Promise<StoredMediaResult> {
  const mime = String(contentType || "image/webp").split(";")[0].trim().toLowerCase();
  const ext = MIME_TO_EXT[mime] || "webp";
  const hexId = newUuidOrHex().replace(/[^a-zA-Z0-9]/g, "").slice(0, 24) || `${Date.now()}`;
  const cleanPrefix = String(prefix || "general")
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9/_-]/g, "");
  const key = `${MEDIA_KEY_PREFIX}/${cleanPrefix}/${hexId}.${ext}`;
  const safeName = String(filename || `media-${hexId.slice(0, 8)}.${ext}`).slice(0, 200);
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  let etag = `"${sha256.slice(0, 32)}"`;
  let storageProvider: "r2" | "neon_blob" = "neon_blob";
  let r2Url = "";

  if (isR2S3Configured(envOverride)) {
    const uploaded = await putMediaObjectR2(
      {
        key,
        body: buf,
        contentType: mime,
        filename: safeName,
        isPublic,
      },
      envOverride
    );
    if (uploaded) {
      etag = uploaded.etag;
      r2Url = uploaded.publicUrl;
      storageProvider = "r2";
    }
  }

  const publicUrl = r2Url || buildPublicMediaUrl(key, envOverride);

  if (isNeonConfiguredCore()) {
    const runQuery = queryFn || defaultNeonMediaQuery;
    const createdAt = new Date().toISOString();
    const base64 = buf.toString("base64");
    try {
      await runQuery(
        `INSERT INTO file_blobs (
           path, owner_id, content_type, filename, data_base64, size_bytes,
           is_public, is_deleted, created_at, r2_key, r2_etag, r2_url, sha256,
           storage_provider, migrated_to_r2_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8::timestamptz, $9, $10, $11, $12, $13, $14::timestamptz)
         ON CONFLICT (path) DO UPDATE SET
           r2_key = COALESCE(EXCLUDED.r2_key, file_blobs.r2_key),
           r2_etag = COALESCE(EXCLUDED.r2_etag, file_blobs.r2_etag),
           r2_url = COALESCE(EXCLUDED.r2_url, file_blobs.r2_url),
           sha256 = COALESCE(EXCLUDED.sha256, file_blobs.sha256),
           storage_provider = EXCLUDED.storage_provider,
           migrated_to_r2_at = COALESCE(EXCLUDED.migrated_to_r2_at, file_blobs.migrated_to_r2_at)`,
        [
          key,
          ownerId || "system",
          mime,
          safeName,
          base64,
          buf.byteLength,
          Boolean(isPublic),
          createdAt,
          storageProvider === "r2" ? key : null,
          etag,
          publicUrl,
          sha256,
          storageProvider,
          storageProvider === "r2" ? createdAt : null,
        ]
      );
    } catch (err: any) {
      if (String(err?.code || "") === "42703") {
        await runQuery(
          `INSERT INTO file_blobs (path, owner_id, content_type, filename, data_base64, size_bytes, is_public, is_deleted, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8::timestamptz)
           ON CONFLICT (path) DO NOTHING`,
          [key, ownerId || "system", mime, safeName, base64, buf.byteLength, Boolean(isPublic), createdAt]
        );
      } else {
        throw err;
      }
    }
  }

  return {
    key,
    proxyPath: buildMediaProxyPath(key),
    publicUrl,
    etag,
    sizeBytes: buf.byteLength,
    contentType: mime,
    isPublic: Boolean(isPublic),
    storageProvider,
  };
}

export async function resolvePublicMediaFromR2OrNeon(
  rawKey: string,
  { headOnly = false }: { headOnly?: boolean } = {},
  envOverride?: Record<string, unknown> | null,
  queryFn?: MediaQueryFn | null
): Promise<ResolvedMediaAsset | null> {
  const cleanKey = normalizeMediaKey(rawKey, envOverride);
  if (!cleanKey) return null;

  if (isR2S3Configured(envOverride)) {
    try {
      const fromR2 = await getMediaObjectR2(cleanKey, { headOnly }, envOverride);
      if (fromR2) {
        if (!fromR2.isPublic) return null;
        return fromR2;
      }
    } catch {
      // Fallback verso Neon se R2 non e raggiungibile
    }
  }

  if (!isNeonConfiguredCore()) return null;

  const runQuery = queryFn || defaultNeonMediaQuery;
  let row: any = null;
  try {
    const res = await runQuery(
      `SELECT path, content_type, data_base64, size_bytes, is_public, r2_etag
       FROM file_blobs
       WHERE (path = $1 OR r2_key = $1)
         AND COALESCE(is_deleted, FALSE) = FALSE
       LIMIT 1`,
      [cleanKey]
    );
    row = res.rows[0] || null;
  } catch (err: any) {
    if (String(err?.code || "") === "42703") {
      const res = await runQuery(
        `SELECT path, content_type, data_base64, size_bytes, is_public
         FROM file_blobs
         WHERE path = $1
           AND COALESCE(is_deleted, FALSE) = FALSE
         LIMIT 1`,
        [cleanKey]
      );
      row = res.rows[0] || null;
    } else {
      throw err;
    }
  }

  if (!row || !row.data_base64 || row.is_public === false) {
    return null;
  }

  const buf = Buffer.from(String(row.data_base64), "base64");
  const etag = formatQuotedEtag(row.r2_etag || "") || computeBufferEtag(buf);
  return {
    key: String(row.path || cleanKey),
    buffer: headOnly ? null : buf,
    contentType: String(row.content_type || inferContentTypeFromKey(cleanKey)),
    etag,
    contentLength: buf.byteLength,
    isPublic: true,
    source: "neon_fallback",
  };
}

export interface MediaHealthOptions {
  runtime: "express" | "cloudflare-pages";
  envOverride?: Record<string, unknown> | null;
  queryFn?: MediaQueryFn | null;
}

export interface MediaHealthReport {
  ok: boolean;
  runtime: "express" | "cloudflare-pages";
  storage: {
    r2Binding: boolean;
    r2S3: boolean;
    bucketName: string;
    publicUrl: string | null;
    proxyPath: string;
    cacheControl: string;
    etag304: boolean;
  };
  neon: {
    configured: boolean;
    reachable: boolean;
    migrationSchemaReady: boolean;
    totalBlobs: number;
    r2MigratedBlobs: number;
    pendingR2Blobs: number;
  };
}

export async function getMediaHealthStatus({
  runtime,
  envOverride,
  queryFn,
}: MediaHealthOptions): Promise<MediaHealthReport> {
  const cfg = getMediaR2Config(envOverride);
  const bucketBinding =
    envOverride && typeof envOverride === "object"
      ? (envOverride as Record<string, unknown>).MEDIA_BUCKET
      : undefined;
  const r2Binding = Boolean(
    bucketBinding &&
      typeof bucketBinding === "object" &&
      typeof (bucketBinding as { get?: unknown }).get === "function"
  );
  const r2S3 = isR2S3Configured(envOverride);
  const neonConfigured = isNeonConfiguredCore();

  let neonReachable = false;
  let migrationSchemaReady = false;
  let totalBlobs = 0;
  let r2MigratedBlobs = 0;
  let pendingR2Blobs = 0;

  if (neonConfigured) {
    const runQuery: MediaQueryFn = queryFn || defaultNeonMediaQuery;
    try {
      const stats = await runQuery(
        `SELECT
           COUNT(*)::int AS total_blobs,
           COUNT(*) FILTER (WHERE r2_key IS NOT NULL AND r2_key <> '')::int AS r2_migrated_blobs
         FROM file_blobs
         WHERE COALESCE(is_deleted, FALSE) = FALSE`
      );
      neonReachable = true;
      migrationSchemaReady = true;
      totalBlobs = Number(stats.rows?.[0]?.total_blobs || 0);
      r2MigratedBlobs = Number(stats.rows?.[0]?.r2_migrated_blobs || 0);
      pendingR2Blobs = Math.max(0, totalBlobs - r2MigratedBlobs);
    } catch (err: any) {
      if (String(err?.code || "") === "42703") {
        try {
          const fallbackStats = await runQuery(
            `SELECT COUNT(*)::int AS total_blobs
             FROM file_blobs
             WHERE COALESCE(is_deleted, FALSE) = FALSE`
          );
          neonReachable = true;
          migrationSchemaReady = false;
          totalBlobs = Number(fallbackStats.rows?.[0]?.total_blobs || 0);
          r2MigratedBlobs = 0;
          pendingR2Blobs = totalBlobs;
        } catch {
          neonReachable = false;
        }
      } else {
        neonReachable = false;
      }
    }
  }

  return {
    ok: r2Binding || r2S3 || neonReachable,
    runtime,
    storage: {
      r2Binding,
      r2S3,
      bucketName: cfg.bucketName,
      publicUrl: cfg.publicUrl || null,
      proxyPath: "/media/",
      cacheControl: MEDIA_CACHE_CONTROL,
      etag304: true,
    },
    neon: {
      configured: neonConfigured,
      reachable: neonReachable,
      migrationSchemaReady,
      totalBlobs,
      r2MigratedBlobs,
      pendingR2Blobs,
    },
  };
}

export async function handleExpressMediaProxy(req: Request, res: Response): Promise<void> {
  const rawParam = String((req.params as any)?.[0] || req.path || "");
  const cleanKey = normalizeMediaKey(rawParam);
  if (!cleanKey) {
    res.status(404).json({ detail: "Risorsa media non trovata." });
    return;
  }

  const headOnly = req.method === "HEAD";
  const asset = await resolvePublicMediaFromR2OrNeon(cleanKey, { headOnly });
  if (!asset) {
    res.status(404).json({ detail: "Risorsa media non trovata." });
    return;
  }

  const headers = buildMediaResponseHeaders({
    contentType: asset.contentType,
    etag: asset.etag,
    isPublic: asset.isPublic,
    contentLength: asset.contentLength,
    source: asset.source,
  });

  const ifNoneMatch = req.headers["if-none-match"];
  const headerEtagVal = Array.isArray(ifNoneMatch) ? ifNoneMatch.join(",") : ifNoneMatch;
  if (matchesIfNoneMatch(headerEtagVal, asset.etag)) {
    res.status(304);
    res.set({
      "Cache-Control": headers["Cache-Control"],
      ETag: headers["ETag"] || asset.etag,
      "X-Content-Type-Options": "nosniff",
      Vary: "Accept-Encoding",
    });
    res.end();
    return;
  }

  res.status(200).set(headers);
  if (headOnly || !asset.buffer) {
    res.end();
    return;
  }
  res.send(asset.buffer);
}
