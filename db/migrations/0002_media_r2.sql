-- CasaLavoroPRO - Migrazione non distruttiva per integrazione media su Cloudflare R2
-- Mantiene intatti tutti i record e la colonna data_base64 su file_blobs come fallback.
-- Nessuna istruzione DROP o DELETE.

BEGIN;

ALTER TABLE file_blobs
  ADD COLUMN IF NOT EXISTS r2_key TEXT;

ALTER TABLE file_blobs
  ADD COLUMN IF NOT EXISTS r2_etag TEXT;

ALTER TABLE file_blobs
  ADD COLUMN IF NOT EXISTS r2_url TEXT;

ALTER TABLE file_blobs
  ADD COLUMN IF NOT EXISTS sha256 TEXT;

ALTER TABLE file_blobs
  ADD COLUMN IF NOT EXISTS storage_provider TEXT NOT NULL DEFAULT 'neon_blob';

ALTER TABLE file_blobs
  ADD COLUMN IF NOT EXISTS migrated_to_r2_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_file_blobs_pending_r2
  ON file_blobs (created_at ASC)
  WHERE COALESCE(is_deleted, FALSE) = FALSE
    AND (r2_key IS NULL OR r2_key = '')
    AND COALESCE(data_base64, '') <> '';

CREATE INDEX IF NOT EXISTS idx_file_blobs_r2_key
  ON file_blobs (r2_key)
  WHERE r2_key IS NOT NULL AND r2_key <> '';

CREATE INDEX IF NOT EXISTS idx_file_blobs_storage_provider
  ON file_blobs (storage_provider, created_at DESC);

COMMIT;
