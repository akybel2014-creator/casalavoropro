-- ============================================================================
-- CasaLavoroPRO - Migrazione additiva e idempotente per categorie prodotti
-- multi-livello del Marketplace (collegabili alle aziende in public.aziende).
--
-- Sicura su database già popolati:
--   - NON modifica categorie_servizi / sottocategorie_servizi / aziende / profili
--   - NON sovrascrive né elimina dati esistenti (ON CONFLICT (slug) DO NOTHING)
-- ============================================================================

BEGIN;

-- 1. Tabella gerarchica multi-livello per le categorie prodotti del marketplace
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

CREATE INDEX IF NOT EXISTS idx_categorie_prodotti_parent_sort
  ON categorie_prodotti (parent_id, sort_order, id);

CREATE INDEX IF NOT EXISTS idx_categorie_prodotti_depth_sort
  ON categorie_prodotti (depth, sort_order, id);

-- 2. Tabella prodotti_marketplace (additiva) + colonne gerarchiche e azienda_id
CREATE TABLE IF NOT EXISTS prodotti_marketplace (
  id SERIAL PRIMARY KEY,
  artigiano_id INTEGER REFERENCES artigiani(id) ON DELETE CASCADE,
  azienda_id TEXT,
  titolo TEXT NOT NULL,
  categoria TEXT DEFAULT 'Bagno',
  sottocategoria TEXT,
  categoria_id INTEGER REFERENCES categorie_prodotti(id) ON DELETE SET NULL,
  categoria_slug TEXT,
  categoria_path TEXT,
  condizione TEXT NOT NULL DEFAULT 'nuovo',
  stato_prodotto TEXT NOT NULL DEFAULT 'nuovo',
  descrizione TEXT,
  prezzo NUMERIC(10,2),
  disponibilita BOOLEAN DEFAULT TRUE,
  immagine_url TEXT,
  creato_il TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE prodotti_marketplace
  ADD COLUMN IF NOT EXISTS azienda_id TEXT,
  ADD COLUMN IF NOT EXISTS categoria_id INTEGER REFERENCES categorie_prodotti(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS categoria_slug TEXT,
  ADD COLUMN IF NOT EXISTS categoria_path TEXT;

CREATE INDEX IF NOT EXISTS idx_prodotti_marketplace_azienda
  ON prodotti_marketplace (azienda_id, creato_il DESC);

CREATE INDEX IF NOT EXISTS idx_prodotti_marketplace_cat_slug
  ON prodotti_marketplace (categoria_slug, condizione);

-- Colonne additive opzionali anche su mercatino per mantenere allineata l'unica vista annunci
ALTER TABLE mercatino
  ADD COLUMN IF NOT EXISTS categoria_id INTEGER,
  ADD COLUMN IF NOT EXISTS categoria_slug TEXT,
  ADD COLUMN IF NOT EXISTS categoria_path TEXT;

-- 3. Seed idempotente e in ordine esatto della gerarchia prodotti
--    Livello 1 (categorie radice: 1. Bagno, 2. Contract, 3. Decor)
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  (NULL, 'bagno',    'Bagno',    1, 1, 'Bagno',    TRUE),
  (NULL, 'contract', 'Contract', 2, 1, 'Contract', TRUE),
  (NULL, 'decor',    'Decor',    3, 1, 'Decor',    TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 2 - sotto 1. Bagno
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno' LIMIT 1), 'bagno/vasche-e-docce',      'Vasche e docce',      1, 2, 'Bagno > Vasche e docce',      TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno' LIMIT 1), 'bagno/arredo-bagno',        'Arredo bagno',        2, 2, 'Bagno > Arredo bagno',        TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno' LIMIT 1), 'bagno/accessori-per-bagno', 'Accessori per bagno', 3, 2, 'Bagno > Accessori per bagno', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno' LIMIT 1), 'bagno/bagni-per-disabili',  'Bagni per disabili',  4, 2, 'Bagno > Bagni per disabili',  TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 3 - sotto 1. Bagno > Vasche e docce
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/vasche-e-docce' LIMIT 1), 'bagno/vasche-e-docce/box-doccia', 'Box doccia', 1, 3, 'Bagno > Vasche e docce > Box doccia', TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 3 - sotto 1. Bagno > Arredo bagno
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/arredo-bagno' LIMIT 1), 'bagno/arredo-bagno/mobili-lavabo',     'Mobili lavabo',     1, 3, 'Bagno > Arredo bagno > Mobili lavabo',     TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/arredo-bagno' LIMIT 1), 'bagno/arredo-bagno/specchi-bagno',     'Specchi bagno',     2, 3, 'Bagno > Arredo bagno > Specchi bagno',     TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/arredo-bagno' LIMIT 1), 'bagno/arredo-bagno/mensole-bagno',     'Mensole bagno',     3, 3, 'Bagno > Arredo bagno > Mensole bagno',     TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/arredo-bagno' LIMIT 1), 'bagno/arredo-bagno/sgabelli-per-bagno', 'Sgabelli per bagno', 4, 3, 'Bagno > Arredo bagno > Sgabelli per bagno', TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 3 - sotto 1. Bagno > Accessori per bagno
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/accessori-per-bagno' LIMIT 1), 'bagno/accessori-per-bagno/porta-asciugamani',   'Porta asciugamani',   1, 3, 'Bagno > Accessori per bagno > Porta asciugamani',   TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/accessori-per-bagno' LIMIT 1), 'bagno/accessori-per-bagno/portasapone',         'Portasapone',         2, 3, 'Bagno > Accessori per bagno > Portasapone',         TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/accessori-per-bagno' LIMIT 1), 'bagno/accessori-per-bagno/dispenser-sapone',    'Dispenser sapone',    3, 3, 'Bagno > Accessori per bagno > Dispenser sapone',    TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/accessori-per-bagno' LIMIT 1), 'bagno/accessori-per-bagno/portaspazzolino',     'Portaspazzolino',     4, 3, 'Bagno > Accessori per bagno > Portaspazzolino',     TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/accessori-per-bagno' LIMIT 1), 'bagno/accessori-per-bagno/porta-accappatoio',   'Porta accappatoio',   5, 3, 'Bagno > Accessori per bagno > Porta accappatoio',   TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/accessori-per-bagno' LIMIT 1), 'bagno/accessori-per-bagno/portarotolo',         'Portarotolo',         6, 3, 'Bagno > Accessori per bagno > Portarotolo',         TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/accessori-per-bagno' LIMIT 1), 'bagno/accessori-per-bagno/scopini',             'Scopini',             7, 3, 'Bagno > Accessori per bagno > Scopini',             TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/accessori-per-bagno' LIMIT 1), 'bagno/accessori-per-bagno/pattumiere-per-bagno', 'Pattumiere per bagno', 8, 3, 'Bagno > Accessori per bagno > Pattumiere per bagno', TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 3 - sotto 1. Bagno > Bagni per disabili
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/bagni-per-disabili' LIMIT 1), 'bagno/bagni-per-disabili/maniglioni-bagno-per-disabili', 'Maniglioni bagno per disabili', 1, 3, 'Bagno > Bagni per disabili > Maniglioni bagno per disabili', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'bagno/bagni-per-disabili' LIMIT 1), 'bagno/bagni-per-disabili/sedili-doccia',                'Sedili doccia',                2, 3, 'Bagno > Bagni per disabili > Sedili doccia',                TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 2 - sotto 2. Contract
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'contract' LIMIT 1), 'contract/arredo-strutture-pubbliche', 'Arredo strutture pubbliche', 1, 2, 'Contract > Arredo strutture pubbliche', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'contract' LIMIT 1), 'contract/arredo-hotel',               'Arredo hotel',               2, 2, 'Contract > Arredo hotel',               TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 3 - sotto 2. Contract > Arredo strutture pubbliche
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'contract/arredo-strutture-pubbliche' LIMIT 1), 'contract/arredo-strutture-pubbliche/arredi-per-bagni-pubblici', 'Arredi per bagni pubblici', 1, 3, 'Contract > Arredo strutture pubbliche > Arredi per bagni pubblici', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'contract/arredo-strutture-pubbliche' LIMIT 1), 'contract/arredo-strutture-pubbliche/bagni-disabili',            'Bagni disabili',            2, 3, 'Contract > Arredo strutture pubbliche > Bagni disabili',            TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 4 - sotto 2. Contract > Arredo strutture pubbliche > Bagni disabili
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'contract/arredo-strutture-pubbliche/bagni-disabili' LIMIT 1), 'contract/arredo-strutture-pubbliche/bagni-disabili/maniglioni-bagno-per-disabili', 'Maniglioni bagno per disabili', 1, 4, 'Contract > Arredo strutture pubbliche > Bagni disabili > Maniglioni bagno per disabili', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'contract/arredo-strutture-pubbliche/bagni-disabili' LIMIT 1), 'contract/arredo-strutture-pubbliche/bagni-disabili/sedili-doccia',                'Sedili doccia',                2, 4, 'Contract > Arredo strutture pubbliche > Bagni disabili > Sedili doccia',                TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 3 - sotto 2. Contract > Arredo hotel
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'contract/arredo-hotel' LIMIT 1), 'contract/arredo-hotel/accessori-bagno-hotel', 'Accessori bagno hotel', 1, 3, 'Contract > Arredo hotel > Accessori bagno hotel', TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 2 - sotto 3. Decor
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'decor' LIMIT 1), 'decor/decorazioni-per-la-casa',                    'Decorazioni per la casa',                    1, 2, 'Decor > Decorazioni per la casa',                    TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'decor' LIMIT 1), 'decor/contenitori-ed-organizzazione-dello-spazio', 'Contenitori ed organizzazione dello spazio', 2, 2, 'Decor > Contenitori ed organizzazione dello spazio', TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 3 - sotto 3. Decor > Decorazioni per la casa
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'decor/decorazioni-per-la-casa' LIMIT 1), 'decor/decorazioni-per-la-casa/posacenere', 'Posacenere', 1, 3, 'Decor > Decorazioni per la casa > Posacenere', TRUE)
ON CONFLICT (slug) DO NOTHING;

--    Livello 3 - sotto 3. Decor > Contenitori ed organizzazione dello spazio
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'decor/contenitori-ed-organizzazione-dello-spazio' LIMIT 1), 'decor/contenitori-ed-organizzazione-dello-spazio/fermaporta', 'Fermaporta', 1, 3, 'Decor > Contenitori ed organizzazione dello spazio > Fermaporta', TRUE)
ON CONFLICT (slug) DO NOTHING;

COMMIT;

-- ============================================================================
-- Verifica post-inserimento (solo lettura):
-- SELECT id, parent_id, depth, sort_order, slug, nome, path
-- FROM categorie_prodotti
-- ORDER BY depth, sort_order, id;
--
-- Collegamento sicuro di un prodotto di Rebellato Vasco S.r.l. ad una categoria:
-- INSERT INTO prodotti_marketplace (
--   azienda_id, titolo, categoria, sottocategoria, categoria_id, categoria_slug, categoria_path,
--   condizione, stato_prodotto, descrizione, prezzo, disponibilita
-- )
-- SELECT
--   az.id,
--   'Esempio prodotto bagno',
--   'Bagno',
--   'Accessori per bagno > Dispenser sapone',
--   cp.id,
--   cp.slug,
--   cp.path,
--   'nuovo',
--   'nuovo',
--   'Descrizione prodotto',
--   49.00,
--   TRUE
-- FROM aziende az
-- JOIN categorie_prodotti cp ON cp.slug = 'bagno/accessori-per-bagno/dispenser-sapone'
-- WHERE az.nome ILIKE '%Rebellato Vasco%'
-- LIMIT 1;
-- ============================================================================
