-- Migrazione additiva e non distruttiva: allineamento tabella canonica `public.categorie_servizi`
-- Non crea tabelle `public.categorie` separate, non esegue DROP/DELETE e preserva tutte le righe
-- esistenti con `attiva = FALSE` (doppioni già riallineati in `aziende.categorie`).
-- Eseguibile più volte in modo idempotente.

CREATE TABLE IF NOT EXISTS public.categorie_servizi (
    slug TEXT PRIMARY KEY,
    nome TEXT UNIQUE NOT NULL,
    ordine INTEGER NOT NULL DEFAULT 0,
    attiva BOOLEAN NOT NULL DEFAULT TRUE,
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.categorie_servizi
    ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_categorie_servizi_attiva_ordine
    ON public.categorie_servizi (attiva, ordine, nome);

-- Seed iniziale eseguito SOLO se `public.categorie_servizi` è completamente vuota,
-- così da non reintrodurre mai doppioni disattivati (`attiva = FALSE`) o categorie rinominate.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.categorie_servizi LIMIT 1) THEN
        INSERT INTO public.categorie_servizi (slug, nome, ordine, attiva) VALUES
            ('edilizia-muratura', 'Edilizia & Muratura', 1, TRUE),
            ('idraulica-termoidraulica', 'Idraulica & Termoidraulica', 2, TRUE),
            ('elettricita-fotovoltaico', 'Elettricità & Fotovoltaico', 3, TRUE),
            ('pittura-cartongesso-finiture', 'Pittura, Cartongesso & Finiture', 4, TRUE),
            ('serramenti-infissi-fabbro', 'Serramenti, Infissi & Fabbro', 5, TRUE),
            ('pavimenti-rivestimenti', 'Pavimenti & Rivestimenti', 6, TRUE),
            ('giardinaggio-esterni', 'Giardinaggio & Esterni', 7, TRUE),
            ('pulizie-sanificazioni-sgomberi', 'Pulizie, Sanificazioni & Sgomberi', 8, TRUE),
            ('traslochi-trasporti', 'Traslochi & Trasporti', 9, TRUE),
            ('tecnici-pratiche-edilizie', 'Tecnici & Pratiche Edilizie', 10, TRUE),
            ('corsi-di-formazione', 'Corsi di formazione', 11, TRUE)
        ON CONFLICT DO NOTHING;
    END IF;
END $$;
