-- Verifica e allineamento idempotente e NON distruttivo per schema UUID su Neon live.
-- Schema verificato su Neon live:
--   - public.aziende.id                       -> uuid
--   - public.review_invites.company_id        -> uuid
--   - public.review_invite_submissions.company_id -> uuid
-- Nessun DROP/DELETE, nessuna colonna rimossa o rinominata.
-- Se le colonne sono gia' uuid questo script non modifica nulla (no-op sicuro).
-- (Il nome file 006_review_invites_company_id_text.sql e' mantenuto solo per stabilita' dei riferimenti.)
--
-- Verifica in sola lettura (Neon SQL Editor):
-- SELECT table_name, column_name, data_type
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND (
--     (table_name = 'aziende' AND column_name = 'id')
--     OR (table_name IN ('review_invites', 'review_invite_submissions') AND column_name = 'company_id')
--     OR (table_name IN ('company_reviews', 'platform_reviews', 'recensioni') AND column_name = 'azienda_id')
--   )
-- ORDER BY table_name, column_name;
--
-- SELECT 'review_invites' AS tbl, COUNT(*) AS totale_inviti FROM public.review_invites
-- UNION ALL
-- SELECT 'review_invite_submissions', COUNT(*) FROM public.review_invite_submissions;

DO $$
DECLARE
  v_type TEXT;
BEGIN
  SELECT data_type
    INTO v_type
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'review_invites'
     AND column_name = 'company_id';

  IF v_type IS NOT NULL AND v_type IN ('text', 'character varying') THEN
    ALTER TABLE public.review_invites
      ALTER COLUMN company_id TYPE UUID USING company_id::uuid;
  END IF;
END $$;

DO $$
DECLARE
  v_type TEXT;
BEGIN
  SELECT data_type
    INTO v_type
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'review_invite_submissions'
     AND column_name = 'company_id';

  IF v_type IS NOT NULL AND v_type IN ('text', 'character varying') THEN
    ALTER TABLE public.review_invite_submissions
      ALTER COLUMN company_id TYPE UUID USING company_id::uuid;
  END IF;
END $$;

-- Mantiene in modo idempotente l'indice composito su (company_id, status, created_at DESC)
CREATE INDEX IF NOT EXISTS idx_review_invites_company_status
  ON public.review_invites (company_id, status, created_at DESC);
