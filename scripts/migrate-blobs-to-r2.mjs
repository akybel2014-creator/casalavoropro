#!/usr/bin/env node
/**
 * Script idempotente e non distruttivo per migrare i blob di `file_blobs` da Neon PostgreSQL a Cloudflare R2.
 * Mantiene sempre intatta la colonna `data_base64` su Neon (nessun DROP o DELETE).
 *
 * Uso:
 *   npm run migrate:dry
 *   node scripts/migrate-blobs-to-r2.mjs --dry-run --limit 10
 *   node scripts/migrate-blobs-to-r2.mjs --batch 25 --limit 200
 *   node scripts/migrate-blobs-to-r2.mjs --rewrite-urls
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import sharp from "sharp";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const { Pool } = pg;

const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";
const PRIVATE_MEDIA_CACHE_CONTROL = "private, no-cache";
const PHOTO_MAX_PX = 800;
const LOGO_MAX_PX = 400;
const WEBP_QUALITY = 70;

function loadEnvFileIfPresent(filename) {
  const full = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(full)) return;
  const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFileIfPresent(".env");
loadEnvFileIfPresent(".env.local");
loadEnvFileIfPresent(".dev.vars");

function parseCliArgs(argv) {
  let dryRun = false;
  let limit = 0;
  let batchSize = 25;
  let prefix = "";
  let optimizeWebp = true;
  let rewriteUrls = false;
  let force = false;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i] || "").trim();
    if (arg === "--help" || arg === "-h") help = true;
    else if (arg === "--dry-run") dryRun = true;
    else if (arg === "--no-optimize") optimizeWebp = false;
    else if (arg === "--rewrite-urls") rewriteUrls = true;
    else if (arg === "--force") force = true;
    else if (arg === "--limit" && argv[i + 1]) limit = Math.max(0, Number(argv[++i]) || 0);
    else if (arg.startsWith("--limit=")) limit = Math.max(0, Number(arg.split("=")[1]) || 0);
    else if (arg === "--batch" && argv[i + 1]) batchSize = Math.max(1, Number(argv[++i]) || 25);
    else if (arg.startsWith("--batch=")) batchSize = Math.max(1, Number(arg.split("=")[1]) || 25);
    else if (arg === "--prefix" && argv[i + 1]) prefix = String(argv[++i] || "").trim();
    else if (arg.startsWith("--prefix=")) prefix = String(arg.split("=")[1] || "").trim();
  }

  return { dryRun, limit, batchSize, prefix, optimizeWebp, rewriteUrls, force, help };
}

function cleanPgConnectionString(raw) {
  let out = String(raw || "").trim();
  if (/^psql\s+/i.test(out)) out = out.replace(/^psql\s+/i, "").trim();
  if (
    (out.startsWith("'") && out.endsWith("'") && out.length >= 2) ||
    (out.startsWith('"') && out.endsWith('"') && out.length >= 2)
  ) {
    out = out.slice(1, -1).trim();
  }
  return out;
}

function formatQuotedEtag(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const unquoted = trimmed.replace(/^W\//i, "").trim().replace(/^"+|"+$/g, "");
  return unquoted ? `"${unquoted}"` : "";
}

function resolveTargetPublicUrl(r2Key, publicUrlBase) {
  const cleanKey = String(r2Key || "").replace(/^\/+/, "");
  if (publicUrlBase) {
    return `${publicUrlBase.replace(/\/+$/, "")}/${cleanKey}`;
  }
  return `/media/${cleanKey}`;
}

async function optimizeBufferToWebpIfNeeded(rawBuf, blobPath, contentType, enableOptimize) {
  const mime = String(contentType || "image/webp").split(";")[0].trim().toLowerCase();
  const isImage = mime.startsWith("image/") && mime !== "image/svg+xml" && mime !== "image/gif";
  if (!enableOptimize || !isImage) {
    return { buffer: rawBuf, contentType: mime, optimized: false };
  }

  const isLogo =
    blobPath.includes("/logo/") ||
    blobPath.includes("/review-avatar") ||
    blobPath.includes("/avatar/");
  const maxPx = isLogo ? LOGO_MAX_PX : PHOTO_MAX_PX;

  try {
    const img = sharp(rawBuf, { failOn: "none" });
    const meta = await img.metadata();
    const needsResize =
      (meta.width && meta.width > maxPx) || (meta.height && meta.height > maxPx);
    const alreadyWebp = mime === "image/webp";

    if (alreadyWebp && !needsResize && rawBuf.byteLength <= 180 * 1024) {
      return { buffer: rawBuf, contentType: "image/webp", optimized: false };
    }

    const pipeline = sharp(rawBuf, { failOn: "none" }).rotate();
    if (needsResize) {
      pipeline.resize({
        width: maxPx,
        height: maxPx,
        fit: "inside",
        withoutEnlargement: true,
      });
    }
    const webpBuf = await pipeline.webp({ quality: WEBP_QUALITY }).toBuffer();
    if (alreadyWebp && webpBuf.byteLength >= rawBuf.byteLength && !needsResize) {
      return { buffer: rawBuf, contentType: "image/webp", optimized: false };
    }
    return { buffer: webpBuf, contentType: "image/webp", optimized: true };
  } catch {
    return { buffer: rawBuf, contentType: mime, optimized: false };
  }
}

async function checkFileBlobsHasR2Columns(pool) {
  const res = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'file_blobs'`
  );
  const cols = new Set(res.rows.map((r) => String(r.column_name)));
  return {
    hasR2Key: cols.has("r2_key"),
    hasR2Etag: cols.has("r2_etag"),
    hasR2Url: cols.has("r2_url"),
    hasSha256: cols.has("sha256"),
    hasStorageProvider: cols.has("storage_provider"),
    hasMigratedAt: cols.has("migrated_to_r2_at"),
  };
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        "Migrazione non distruttiva blob Neon -> Cloudflare R2",
        "Opzioni:",
        "  --dry-run         Simula la migrazione senza scrivere su R2 o Neon",
        "  --limit <N>       Numero massimo di record da elaborare (0 = tutti)",
        "  --batch <N>       Dimensione batch query (default: 25)",
        "  --prefix <str>    Filtra file_blobs.path per prefisso",
        "  --no-optimize     Disattiva ottimizzazione sharp WebP",
        "  --force           Riesegue upload anche se r2_key e gia valorizzata",
        "  --rewrite-urls    Aggiorna i riferimenti /api/files/* verso MEDIA_PUBLIC_URL o /media/*",
      ].join("\n")
    );
    process.exit(0);
  }

  const conn = cleanPgConnectionString(
    process.env.NEON_DATABASE_URL ||
      process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      ""
  );
  if (!conn) {
    console.error("Errore: imposta NEON_DATABASE_URL o DATABASE_URL prima di eseguire lo script.");
    process.exit(1);
  }

  const r2AccountId = String(process.env.R2_ACCOUNT_ID || "").trim();
  const r2Endpoint =
    String(process.env.R2_ENDPOINT || "").trim().replace(/\/+$/, "") ||
    (r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : "");
  const r2AccessKeyId = String(process.env.R2_ACCESS_KEY_ID || "").trim();
  const r2SecretAccessKey = String(process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const r2Bucket =
    String(process.env.R2_BUCKET || process.env.R2_BUCKET_NAME || "").trim() ||
    "casalavoropro-media";
  const publicUrlBase = String(process.env.MEDIA_PUBLIC_URL || "").trim().replace(/\/+$/, "");

  const hasR2Creds = Boolean(r2Endpoint && r2AccessKeyId && r2SecretAccessKey && r2Bucket);
  if (!opts.dryRun && !hasR2Creds) {
    console.error(
      "Errore: variabili R2 mancanti (R2_ACCOUNT_ID/R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY). Usa --dry-run per simulare."
    );
    process.exit(1);
  }

  const isLocalPg = /localhost|127\.0\.0\.1/i.test(conn);
  const pool = new Pool({
    connectionString: conn,
    max: 4,
    ssl: isLocalPg ? undefined : { rejectUnauthorized: false },
  });

  const s3 = hasR2Creds
    ? new S3Client({
        region: "auto",
        endpoint: r2Endpoint,
        credentials: {
          accessKeyId: r2AccessKeyId,
          secretAccessKey: r2SecretAccessKey,
        },
        forcePathStyle: true,
      })
    : null;

  try {
    const colInfo = await checkFileBlobsHasR2Columns(pool);
    if (!opts.dryRun && (!colInfo.hasR2Key || !colInfo.hasStorageProvider)) {
      console.error(
        "Errore: esegui prima db/migrations/0002_media_r2.sql su Neon per aggiungere le colonne R2 a file_blobs."
      );
      process.exit(1);
    }

    const whereParts = [
      "COALESCE(is_deleted, FALSE) = FALSE",
      "COALESCE(data_base64, '') <> ''",
    ];
    const params = [];
    if (!opts.force && colInfo.hasR2Key) {
      whereParts.push("(r2_key IS NULL OR r2_key = '')");
    }
    if (opts.prefix) {
      params.push(`${opts.prefix}%`);
      whereParts.push(`path LIKE $${params.length}`);
    }

    const limitClause = opts.limit > 0 ? `LIMIT ${Number(opts.limit)}` : "";
    const selectCols = [
      "path",
      "content_type",
      "filename",
      "data_base64",
      "size_bytes",
      "is_public",
      colInfo.hasR2Key ? "r2_key" : "NULL::text AS r2_key",
    ].join(", ");

    const { rows } = await pool.query(
      `SELECT ${selectCols}
       FROM file_blobs
       WHERE ${whereParts.join(" AND ")}
       ORDER BY created_at ASC
       ${limitClause}`,
      params
    );

    console.log(
      `[R2 Migration] Trovati ${rows.length} blob candidati (dryRun=${opts.dryRun}, optimizeWebp=${opts.optimizeWebp}, bucket=${r2Bucket}).`
    );

    let processed = 0;
    let uploaded = 0;
    let skipped = 0;
    let originalTotalBytes = 0;
    let finalTotalBytes = 0;

    for (let offset = 0; offset < rows.length; offset += opts.batchSize) {
      const batch = rows.slice(offset, offset + opts.batchSize);
      for (const row of batch) {
        processed++;
        const blobPath = String(row.path || "").replace(/^\/+/, "");
        const isPublic = row.is_public !== false;
        const rawBuf = Buffer.from(String(row.data_base64 || ""), "base64");
        originalTotalBytes += rawBuf.byteLength;

        const { buffer, contentType, optimized } = await optimizeBufferToWebpIfNeeded(
          rawBuf,
          blobPath,
          row.content_type,
          opts.optimizeWebp
        );
        finalTotalBytes += buffer.byteLength;

        const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
        const localEtag = `"${sha256.slice(0, 32)}"`;
        const targetUrl = resolveTargetPublicUrl(blobPath, publicUrlBase);
        const cacheControl = isPublic ? MEDIA_CACHE_CONTROL : PRIVATE_MEDIA_CACHE_CONTROL;

        if (opts.dryRun) {
          console.log(
            `[DRY-RUN] ${blobPath} | ${rawBuf.byteLength}B -> ${buffer.byteLength}B (${contentType}, webpOpt=${optimized}) -> ${targetUrl}`
          );
          continue;
        }

        let existsWithSameEtag = false;
        if (!opts.force && s3) {
          try {
            const head = await s3.send(
              new HeadObjectCommand({ Bucket: r2Bucket, Key: blobPath })
            );
            const remoteEtag = formatQuotedEtag(head.ETag || "");
            if (remoteEtag && remoteEtag === localEtag) {
              existsWithSameEtag = true;
            }
          } catch {
            existsWithSameEtag = false;
          }
        }

        let finalEtag = localEtag;
        if (!existsWithSameEtag && s3) {
          const putRes = await s3.send(
            new PutObjectCommand({
              Bucket: r2Bucket,
              Key: blobPath,
              Body: buffer,
              ContentType: contentType,
              CacheControl: cacheControl,
              Metadata: {
                filename: String(row.filename || "").slice(0, 200),
                sha256,
              },
            })
          );
          finalEtag = formatQuotedEtag(putRes.ETag || "") || localEtag;
          uploaded++;
        } else {
          skipped++;
        }

        const nowIso = new Date().toISOString();
        await pool.query(
          `UPDATE file_blobs
           SET r2_key = $1,
               r2_etag = $2,
               r2_url = $3,
               sha256 = $4,
               storage_provider = 'r2',
               migrated_to_r2_at = $5::timestamptz
           WHERE path = $6`,
          [blobPath, finalEtag, targetUrl, sha256, nowIso, row.path]
        );
      }
    }

    if (opts.rewriteUrls && !opts.dryRun) {
      const targetPrefix = publicUrlBase ? `${publicUrlBase}/` : "/media/";
      const rewriteQueries = [
        `UPDATE aziende
         SET logo_url = REPLACE(logo_url, '/api/files/', $1)
         WHERE logo_url LIKE '/api/files/%'`,
        `UPDATE mercatino
         SET immagine_url = REPLACE(immagine_url, '/api/files/', $1)
         WHERE immagine_url LIKE '/api/files/%'`,
        `UPDATE prodotti_marketplace
         SET immagine_url = REPLACE(immagine_url, '/api/files/', $1)
         WHERE immagine_url LIKE '/api/files/%'`,
        `UPDATE company_reviews
         SET avatar_url = REPLACE(avatar_url, '/api/files/', $1)
         WHERE avatar_url LIKE '/api/files/%'`,
      ];
      for (const q of rewriteQueries) {
        await pool.query(q, [targetPrefix]).catch(() => {});
      }
      console.log(`[R2 Migration] Riferimenti /api/files/* aggiornati a ${targetPrefix}`);
    }

    console.log(
      `[R2 Migration] Completato: elaborati=${processed}, caricati=${uploaded}, gia_presenti=${skipped}, bytes_in=${originalTotalBytes}, bytes_out=${finalTotalBytes}.`
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[R2 Migration] Errore:", err?.message || err);
  process.exit(1);
});
