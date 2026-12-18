-- Migrazione 0003: audit log di sicurezza e accettazione termini in registrazione
-- Operazioni esclusivamente additive (nessun DROP/DELETE su dati esistenti).

ALTER TABLE profili
  ADD COLUMN IF NOT EXISTS ip_address TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS user_agent TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS accepted_terms_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_version TEXT DEFAULT '';

ALTER TABLE aziende
  ADD COLUMN IF NOT EXISTS ip_address TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS user_agent TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS accepted_terms_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_version TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS registration_audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  azienda_id TEXT,
  role TEXT NOT NULL,
  email TEXT NOT NULL,
  piva TEXT DEFAULT '',
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  accepted_terms BOOLEAN NOT NULL DEFAULT FALSE,
  accepted_terms_at TIMESTAMPTZ,
  terms_version TEXT NOT NULL DEFAULT 'v1.0-2026',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registration_audit_logs_user_id ON registration_audit_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_registration_audit_logs_created_at ON registration_audit_logs (created_at DESC);
