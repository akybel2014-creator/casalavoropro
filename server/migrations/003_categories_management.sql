-- ============================================================================
-- CasaLavoroPRO - Migrazione additiva gestione categorie e sottocategorie
--
-- Obiettivo:
--   1. Garantire l'esistenza di categorie_servizi, sottocategorie_servizi e
--      categorie_prodotti con relazione padre-figlio, slug univoco, ordine e
--      stato attivo.
--   2. Aggiungere in modo idempotente le colonne additive `translations` (JSONB
--      per mapping multilingua it/es/en/pt/fr/de) e `updated_at` (TIMESTAMPTZ)
--      senza alterare o eliminare righe esistenti.
--   3. Aggiungere indici additivi di supporto per ordinamento e stato attivo.
--
-- Sicurezza: nessun DROP, nessun DELETE, nessun UPDATE distruttivo.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS categorie_servizi (
  slug TEXT PRIMARY KEY,
  nome TEXT UNIQUE NOT NULL,
  ordine INTEGER NOT NULL DEFAULT 0,
  attiva BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS sottocategorie_servizi (
  slug TEXT PRIMARY KEY,
  categoria_slug TEXT NOT NULL REFERENCES categorie_servizi(slug) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  ordine INTEGER NOT NULL DEFAULT 0,
  attiva BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (categoria_slug, nome)
);

CREATE TABLE IF NOT EXISTS categorie_prodotti (
  id SERIAL PRIMARY KEY,
  parent_id INTEGER REFERENCES categorie_prodotti(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  depth INTEGER NOT NULL DEFAULT 1,
  path TEXT NOT NULL DEFAULT '',
  attiva BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Colonne additive per traduzioni multilingua e tracciamento aggiornamento
ALTER TABLE categorie_servizi
  ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE sottocategorie_servizi
  ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE categorie_prodotti
  ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Indici additivi per query di albero e selettori admin/pubblici
CREATE INDEX IF NOT EXISTS idx_categorie_servizi_attiva_ordine
  ON categorie_servizi (attiva, ordine, nome);

CREATE INDEX IF NOT EXISTS idx_sottocategorie_servizi_cat_ordine
  ON sottocategorie_servizi (categoria_slug, attiva, ordine, nome);

CREATE INDEX IF NOT EXISTS idx_categorie_prodotti_attiva_sort
  ON categorie_prodotti (attiva, depth, sort_order, id);

COMMIT;

-- ============================================================================
-- VERIFICA POST-MIGRAZIONE (sola lettura)
-- ============================================================================
-- SELECT table_name, column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND table_name IN ('categorie_servizi', 'sottocategorie_servizi', 'categorie_prodotti')
-- ORDER BY table_name, ordinal_position;
