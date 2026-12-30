-- ============================================================================
-- CasaLavoroPRO - Seed idempotente macrocategorie e sottocategorie mancanti
--
-- Sicura su database Neon gia popolati:
--   - NON elimina ne modifica righe storiche o aziende esistenti
--   - Usa INSERT ... ON CONFLICT DO NOTHING (nessun duplicato)
--   - Risolve lo slug padre anche se una macrocategoria esiste gia con lo
--     stesso nome ma slug diverso
--   - Ordine macrocategorie: 12..17 (dopo le voci storiche 1..11)
-- ============================================================================

BEGIN;

-- Garantisce la presenza delle tabelle senza alterare dati esistenti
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

-- 1. Inserimento macrocategorie mancanti
INSERT INTO categorie_servizi (slug, nome, ordine, attiva)
VALUES
  ('progettazione-e-direzione-lavori', 'Progettazione e direzione lavori', 12, TRUE),
  ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 13, TRUE),
  ('impianti-energia-e-certificazioni', 'Impianti, energia e certificazioni', 14, TRUE),
  ('sicurezza-acustica-e-norme', 'Sicurezza, acustica e norme', 15, TRUE),
  ('consulenza-operativa-e-bonus', 'Consulenza operativa e bonus', 16, TRUE),
  ('legale-e-avvocati', 'Legale e Avvocati', 17, TRUE)
ON CONFLICT DO NOTHING;

-- 2. Inserimento sottocategorie mancanti (43 voci totali)
INSERT INTO sottocategorie_servizi (slug, categoria_slug, nome, ordine, attiva)
SELECT
  c.slug || '-' || v.sub_slug,
  c.slug,
  v.nome,
  v.ordine,
  TRUE
FROM (
  VALUES
    -- Progettazione e direzione lavori (7)
    ('progettazione-e-direzione-lavori', 'Progettazione e direzione lavori', 'architetti', 'Architetti', 1),
    ('progettazione-e-direzione-lavori', 'Progettazione e direzione lavori', 'ingegneri-civili-e-strutturali', 'Ingegneri civili e strutturali', 2),
    ('progettazione-e-direzione-lavori', 'Progettazione e direzione lavori', 'ingegneri-edili', 'Ingegneri edili', 3),
    ('progettazione-e-direzione-lavori', 'Progettazione e direzione lavori', 'geometri', 'Geometri', 4),
    ('progettazione-e-direzione-lavori', 'Progettazione e direzione lavori', 'periti-edili', 'Periti edili', 5),
    ('progettazione-e-direzione-lavori', 'Progettazione e direzione lavori', 'interior-designer-arredatori-d-interni', 'Interior designer / Arredatori d''interni', 6),
    ('progettazione-e-direzione-lavori', 'Progettazione e direzione lavori', 'progettisti-del-verde-paesaggisti', 'Progettisti del verde / Paesaggisti', 7),

    -- Catasto, rilievi e pratiche (8)
    ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 'pratiche-edilizie-e-cila-scia-permessi', 'Pratiche edilizie e CILA / SCIA / Permessi', 1),
    ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 'catasto-e-volture-catastali', 'Catasto e volture catastali', 2),
    ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 'rilievi-topografici-e-laser-scanner', 'Rilievi topografici e laser scanner', 3),
    ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 'droni-per-ispezioni-e-rilievi', 'Droni per ispezioni e rilievi', 4),
    ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 'frazionamenti-e-riconfinazioni', 'Frazionamenti e riconfinazioni', 5),
    ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 'stime-immobiliari-e-perizie-di-parte', 'Stime immobiliari e perizie di parte', 6),
    ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 'consulenze-tecniche-ctp', 'Consulenze tecniche (CTP)', 7),
    ('catasto-rilievi-e-pratiche', 'Catasto, rilievi e pratiche', 'accatastamenti-e-planimetrie', 'Accatastamenti e planimetrie', 8),

    -- Impianti, energia e certificazioni (7)
    ('impianti-energia-e-certificazioni', 'Impianti, energia e certificazioni', 'certificazioni-energetiche-ape', 'Certificazioni energetiche (APE)', 1),
    ('impianti-energia-e-certificazioni', 'Impianti, energia e certificazioni', 'termotecnici-ingegneri-energetici', 'Termotecnici / Ingegneri energetici', 2),
    ('impianti-energia-e-certificazioni', 'Impianti, energia e certificazioni', 'diagnosi-energetiche-e-riqualificazione', 'Diagnosi energetiche e riqualificazione', 3),
    ('impianti-energia-e-certificazioni', 'Impianti, energia e certificazioni', 'progettazione-impianti-elettrici', 'Progettazione impianti elettrici', 4),
    ('impianti-energia-e-certificazioni', 'Impianti, energia e certificazioni', 'progettazione-impianti-idrici-e-termoidraulici', 'Progettazione impianti idrici e termoidraulici', 5),
    ('impianti-energia-e-certificazioni', 'Impianti, energia e certificazioni', 'collaudi-e-verifiche-impianti', 'Collaudi e verifiche impianti', 6),
    ('impianti-energia-e-certificazioni', 'Impianti, energia e certificazioni', 'consulenti-fotovoltaico-e-comunita-energetiche', 'Consulenti fotovoltaico e comunità energetiche', 7),

    -- Sicurezza, acustica e norme (7)
    ('sicurezza-acustica-e-norme', 'Sicurezza, acustica e norme', 'coordinatori-della-sicurezza-csp-cse', 'Coordinatori della sicurezza (CSP / CSE)', 1),
    ('sicurezza-acustica-e-norme', 'Sicurezza, acustica e norme', 'piani-di-sicurezza-e-cantieri-psc-pos', 'Piani di sicurezza e cantieri (PSC / POS)', 2),
    ('sicurezza-acustica-e-norme', 'Sicurezza, acustica e norme', 'tecnici-competenti-in-acustica', 'Tecnici competenti in acustica', 3),
    ('sicurezza-acustica-e-norme', 'Sicurezza, acustica e norme', 'prevenzione-incendi-e-pratiche-vv-f', 'Prevenzione incendi e pratiche VV.F.', 4),
    ('sicurezza-acustica-e-norme', 'Sicurezza, acustica e norme', 'geologi-e-indagini-geognostiche', 'Geologi e indagini geognostiche', 5),
    ('sicurezza-acustica-e-norme', 'Sicurezza, acustica e norme', 'collaudatori-statici-e-strutturali', 'Collaudatori statici e strutturali', 6),
    ('sicurezza-acustica-e-norme', 'Sicurezza, acustica e norme', 'direzione-lavori-e-contabilita-di-cantiere', 'Direzione lavori e contabilità di cantiere', 7),

    -- Consulenza operativa e bonus (4)
    ('consulenza-operativa-e-bonus', 'Consulenza operativa e bonus', 'pratiche-detrazioni-e-bonus-edilizi', 'Pratiche detrazioni e bonus edilizi', 1),
    ('consulenza-operativa-e-bonus', 'Consulenza operativa e bonus', 'computi-metrici-e-capitolati', 'Computi metrici e capitolati', 2),
    ('consulenza-operativa-e-bonus', 'Consulenza operativa e bonus', 'gestione-appalti-e-verifica-fornitori', 'Gestione appalti e verifica fornitori', 3),
    ('consulenza-operativa-e-bonus', 'Consulenza operativa e bonus', 'due-diligence-tecnico-immobiliare', 'Due diligence tecnico-immobiliare', 4),

    -- Legale e Avvocati (10)
    ('legale-e-avvocati', 'Legale e Avvocati', 'avvocato-civilista', 'Avvocato civilista', 1),
    ('legale-e-avvocati', 'Legale e Avvocati', 'avvocato-penalista', 'Avvocato penalista', 2),
    ('legale-e-avvocati', 'Legale e Avvocati', 'avvocato-del-lavoro', 'Avvocato del lavoro', 3),
    ('legale-e-avvocati', 'Legale e Avvocati', 'avvocato-amministrativista', 'Avvocato amministrativista', 4),
    ('legale-e-avvocati', 'Legale e Avvocati', 'avvocato-tributarista-fiscale', 'Avvocato tributarista / fiscale', 5),
    ('legale-e-avvocati', 'Legale e Avvocati', 'diritto-immobiliare-e-locazioni', 'Diritto immobiliare e locazioni', 6),
    ('legale-e-avvocati', 'Legale e Avvocati', 'diritto-condominiale', 'Diritto condominiale', 7),
    ('legale-e-avvocati', 'Legale e Avvocati', 'recupero-crediti-e-contrattualistica', 'Recupero crediti e contrattualistica', 8),
    ('legale-e-avvocati', 'Legale e Avvocati', 'risarcimento-danni-e-infortunistica', 'Risarcimento danni e infortunistica', 9),
    ('legale-e-avvocati', 'Legale e Avvocati', 'consulenza-legale-per-imprese-e-appalti', 'Consulenza legale per imprese e appalti', 10)
) AS v(cat_slug, cat_nome, sub_slug, nome, ordine)
JOIN categorie_servizi c
  ON c.slug = v.cat_slug OR LOWER(BTRIM(c.nome)) = LOWER(BTRIM(v.cat_nome))
ON CONFLICT DO NOTHING;

COMMIT;

-- ============================================================================
-- VERIFICA POST-SEED (sola lettura)
-- ============================================================================
-- SELECT c.ordine, c.slug, c.nome, c.attiva, COUNT(s.slug) AS num_sottocategorie
-- FROM categorie_servizi c
-- LEFT JOIN sottocategorie_servizi s ON s.categoria_slug = c.slug
-- GROUP BY c.slug, c.nome, c.ordine, c.attiva
-- ORDER BY c.ordine ASC, c.nome ASC;
