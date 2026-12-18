-- CasaLavoroPRO — Migrazione SQL additiva su Neon per tabella aziende
-- Obiettivo:
--   1. Aggiungere colonne nullable `locale` e `country_code` senza alterare o cancellare righe esistenti.
--   2. Aggiungere colonna calcolata `piva_it_normalized` (STORED) per normalizzare il prefisso "IT"
--      sulle Partite IVA italiane a 11 cifre senza modificare il valore originale di `piva` nelle righe esistenti.
--   3. Creare indici additivi di supporto per query multi-paese.
--
-- Sicurezza: nessun UPDATE, nessun DELETE, nessun DROP. Tutte le righe esistenti restano intatte.

BEGIN;

ALTER TABLE aziende
  ADD COLUMN IF NOT EXISTS locale TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS country_code VARCHAR(8) DEFAULT NULL;

ALTER TABLE aziende
  ADD COLUMN IF NOT EXISTS piva_it_normalized TEXT GENERATED ALWAYS AS (
    CASE
      WHEN UPPER(REGEXP_REPLACE(BTRIM(COALESCE(piva, '')), '[\s.\-/]+', '', 'g')) ~ '^IT[0-9]{11}$'
        THEN UPPER(REGEXP_REPLACE(BTRIM(piva), '[\s.\-/]+', '', 'g'))
      WHEN REGEXP_REPLACE(BTRIM(COALESCE(piva, '')), '[\s.\-/]+', '', 'g') ~ '^[0-9]{11}$'
       AND UPPER(COALESCE(NULLIF(BTRIM(country_code), ''), NULLIF(BTRIM(locale), ''), 'IT')) = 'IT'
        THEN 'IT' || REGEXP_REPLACE(BTRIM(piva), '[\s.\-/]+', '', 'g')
      ELSE NULLIF(UPPER(REGEXP_REPLACE(BTRIM(COALESCE(piva, '')), '[\s.\-/]+', '', 'g')), '')
    END
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_aziende_locale ON aziende (locale);
CREATE INDEX IF NOT EXISTS idx_aziende_country_code ON aziende (country_code);
CREATE INDEX IF NOT EXISTS idx_aziende_piva_it_normalized ON aziende (piva_it_normalized);

COMMIT;

-- =====================================================================
-- VERIFICA POST-MIGRAZIONE (sola lettura)
-- =====================================================================

-- 1) Verifica definizione colonne aggiunte (locale e country_code devono risultare is_nullable = YES)
SELECT
  column_name,
  data_type,
  is_nullable,
  column_default,
  is_generated,
  generation_expression
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'aziende'
  AND column_name IN ('locale', 'country_code', 'piva', 'piva_it_normalized')
ORDER BY column_name;

-- 2) Verifica integrità righe esistenti e distribuzione normalizzazione IT senza alterazioni
SELECT
  COUNT(*) AS totale_righe,
  COUNT(*) FILTER (WHERE locale IS NULL) AS righe_locale_null,
  COUNT(*) FILTER (WHERE country_code IS NULL) AS righe_country_code_null,
  COUNT(*) FILTER (WHERE piva IS NOT NULL AND BTRIM(piva) <> '') AS righe_con_piva,
  COUNT(*) FILTER (WHERE piva_it_normalized ~ '^IT[0-9]{11}$') AS righe_piva_it_normalizzate
FROM aziende;

-- 3) Verifica presenza indici creati
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'aziende'
  AND indexname IN (
    'idx_aziende_locale',
    'idx_aziende_country_code',
    'idx_aziende_piva_it_normalized'
  )
ORDER BY indexname;
