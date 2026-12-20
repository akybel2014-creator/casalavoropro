-- Migrazione SQL additiva e idempotente per inviti di recensione diretta tramite link WhatsApp
-- Compatibile con Neon PostgreSQL (nessuna cancellazione o modifica distruttiva di dati esistenti)

CREATE TABLE IF NOT EXISTS review_invites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash TEXT NOT NULL UNIQUE,
    token_hint TEXT NOT NULL DEFAULT '',
    azienda_id TEXT NOT NULL,
    azienda_nome TEXT,
    recipient_name TEXT,
    label TEXT,
    locale TEXT NOT NULL DEFAULT 'it',
    consent_verified BOOLEAN NOT NULL DEFAULT TRUE,
    max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1 AND max_uses <= 100),
    uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'revoked', 'expired')),
    expires_at TIMESTAMPTZ NOT NULL,
    last_used_at TIMESTAMPTZ,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_review_invites_azienda_status
    ON review_invites (azienda_id, status, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_review_invites_token_hash
    ON review_invites (token_hash);

CREATE TABLE IF NOT EXISTS review_invite_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invite_id UUID NOT NULL REFERENCES review_invites(id) ON DELETE CASCADE,
    review_id TEXT,
    ip_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_review_invite_submissions_invite
    ON review_invite_submissions (invite_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_review_invite_submissions_ip
    ON review_invite_submissions (ip_hash, created_at DESC);

-- Colonne additive opzionali su company_reviews per tracciare origine e consenso verificato
ALTER TABLE company_reviews
    ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'direct',
    ADD COLUMN IF NOT EXISTS invite_id UUID,
    ADD COLUMN IF NOT EXISTS consent_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_company_reviews_invite_id
    ON company_reviews (invite_id)
    WHERE invite_id IS NOT NULL;

-- Verifica post-migrazione (sola lettura):
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('review_invites', 'review_invite_submissions');
