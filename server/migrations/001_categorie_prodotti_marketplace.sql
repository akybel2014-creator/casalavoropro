-- ============================================================================
-- CasaLavoroPRO - Migrazione additiva e idempotente per le 8 macro-categorie
-- Noleggio & Marketplace + modalità tariffa (giorno / ora / chiedi_info)
-- e contatti rapidi (WhatsApp / Email) su public.mercatino.
-- ============================================================================

BEGIN;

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

CREATE TABLE IF NOT EXISTS prodotti_marketplace (
  id SERIAL PRIMARY KEY,
  artigiano_id INTEGER REFERENCES artigiani(id) ON DELETE CASCADE,
  azienda_id TEXT,
  titolo TEXT NOT NULL,
  categoria TEXT DEFAULT 'Vendita & Usato',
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

ALTER TABLE mercatino
  ADD COLUMN IF NOT EXISTS categoria_id INTEGER,
  ADD COLUMN IF NOT EXISTS categoria_slug TEXT,
  ADD COLUMN IF NOT EXISTS categoria_path TEXT,
  ADD COLUMN IF NOT EXISTS modalita_prezzo TEXT DEFAULT 'giorno',
  ADD COLUMN IF NOT EXISTS chiedi_info BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS telefono_whatsapp TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS email_contatto TEXT DEFAULT '';

ALTER TABLE mercatino
  ALTER COLUMN prezzo DROP NOT NULL,
  ALTER COLUMN prezzo SET DEFAULT NULL;

-- Upsert delle 8 macro-categorie radice
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  (NULL, 'edilizia',                   'Edilizia',                   1, 1, 'Edilizia',                   TRUE),
  (NULL, 'movimentazione',             'Movimentazione',             2, 1, 'Movimentazione',             TRUE),
  (NULL, 'giardinaggio',               'Giardinaggio',               3, 1, 'Giardinaggio',               TRUE),
  (NULL, 'climatizzazione-ed-eventi',  'Climatizzazione ed eventi',  4, 1, 'Climatizzazione ed eventi',  TRUE),
  (NULL, 'illuminazione-e-generatori', 'Illuminazione e generatori', 5, 1, 'Illuminazione e generatori', TRUE),
  (NULL, 'pulizia',                    'Pulizia',                    6, 1, 'Pulizia',                    TRUE),
  (NULL, 'autonoleggio',               'Autonoleggio',               7, 1, 'Autonoleggio',               TRUE),
  (NULL, 'vendita-usato',              'Vendita & Usato',            8, 1, 'Vendita & Usato',            TRUE)
ON CONFLICT (slug) DO UPDATE SET
  parent_id = EXCLUDED.parent_id,
  nome = EXCLUDED.nome,
  sort_order = EXCLUDED.sort_order,
  depth = EXCLUDED.depth,
  path = EXCLUDED.path,
  attiva = TRUE;

-- 1. Edilizia
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'edilizia' LIMIT 1), 'edilizia/betoniere-e-impastatrici',                'Betoniere e impastatrici',                1, 2, 'Edilizia > Betoniere e impastatrici',                TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'edilizia' LIMIT 1), 'edilizia/demolizione-e-martelli-demolitori',       'Demolizione e martelli demolitori',       2, 2, 'Edilizia > Demolizione e martelli demolitori',       TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'edilizia' LIMIT 1), 'edilizia/levigatrici-scanalatrici-e-carteggiatrici', 'Levigatrici, scanalatrici e carteggiatrici', 3, 2, 'Edilizia > Levigatrici, scanalatrici e carteggiatrici', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'edilizia' LIMIT 1), 'edilizia/taglio-carotaggio-e-troncatrici',         'Taglio, carotaggio e troncatrici',         4, 2, 'Edilizia > Taglio, carotaggio e troncatrici',         TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'edilizia' LIMIT 1), 'edilizia/compattazione-vibrazione-e-costipatori',  'Compattazione, vibrazione e costipatori',  5, 2, 'Edilizia > Compattazione, vibrazione e costipatori',  TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'edilizia' LIMIT 1), 'edilizia/ponteggi-puntelli-e-casseforme',          'Ponteggi, puntelli e casseforme',          6, 2, 'Edilizia > Ponteggi, puntelli e casseforme',          TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'edilizia' LIMIT 1), 'edilizia/misurazione-livelle-laser-e-tracciatori', 'Misurazione, livelle laser e tracciatori', 7, 2, 'Edilizia > Misurazione, livelle laser e tracciatori', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'edilizia' LIMIT 1), 'edilizia/attrezzatura-manuale-e-accessori-cantiere', 'Attrezzatura manuale e accessori cantiere', 8, 2, 'Edilizia > Attrezzatura manuale e accessori cantiere', TRUE)
ON CONFLICT (slug) DO UPDATE SET parent_id = EXCLUDED.parent_id, nome = EXCLUDED.nome, sort_order = EXCLUDED.sort_order, depth = EXCLUDED.depth, path = EXCLUDED.path, attiva = TRUE;

-- 2. Movimentazione
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'movimentazione' LIMIT 1), 'movimentazione/piattaforme-aeree',                             'Piattaforme aeree',                             1, 2, 'Movimentazione > Piattaforme aeree',                             TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'movimentazione' LIMIT 1), 'movimentazione/trabatelli-e-scale-professionali',              'Trabatelli e scale professionali',              2, 2, 'Movimentazione > Trabatelli e scale professionali',              TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'movimentazione' LIMIT 1), 'movimentazione/transpallet-manuali-ed-elettrici',              'Transpallet manuali ed elettrici',              3, 2, 'Movimentazione > Transpallet manuali ed elettrici',              TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'movimentazione' LIMIT 1), 'movimentazione/carrelli-elevatori-e-sollevatori-telescopici',  'Carrelli elevatori e sollevatori telescopici',  4, 2, 'Movimentazione > Carrelli elevatori e sollevatori telescopici',  TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'movimentazione' LIMIT 1), 'movimentazione/movimento-terra-miniescavatori-minipale-dumper', 'Movimento terra (miniescavatori, minipale, dumper)', 5, 2, 'Movimentazione > Movimento terra (miniescavatori, minipale, dumper)', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'movimentazione' LIMIT 1), 'movimentazione/argani-paranchi-e-sollevamento-carichi',        'Argani, paranchi e sollevamento carichi',        6, 2, 'Movimentazione > Argani, paranchi e sollevamento carichi',        TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'movimentazione' LIMIT 1), 'movimentazione/rampe-di-carico-e-carrelli-trasporto',          'Rampe di carico e carrelli trasporto',          7, 2, 'Movimentazione > Rampe di carico e carrelli trasporto',          TRUE)
ON CONFLICT (slug) DO UPDATE SET parent_id = EXCLUDED.parent_id, nome = EXCLUDED.nome, sort_order = EXCLUDED.sort_order, depth = EXCLUDED.depth, path = EXCLUDED.path, attiva = TRUE;

-- 3. Giardinaggio
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'giardinaggio' LIMIT 1), 'giardinaggio/motoseghe-e-potatori',                   'Motoseghe e potatori',                   1, 2, 'Giardinaggio > Motoseghe e potatori',                   TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'giardinaggio' LIMIT 1), 'giardinaggio/biotrituratori-e-cippatrici',             'Biotrituratori e cippatrici',             2, 2, 'Giardinaggio > Biotrituratori e cippatrici',             TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'giardinaggio' LIMIT 1), 'giardinaggio/rasaerba-trattorini-e-decespugliatori',   'Rasaerba, trattorini e decespugliatori',   3, 2, 'Giardinaggio > Rasaerba, trattorini e decespugliatori',   TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'giardinaggio' LIMIT 1), 'giardinaggio/tagliasiepi-e-soffiatori',                'Tagliasiepi e soffiatori',                4, 2, 'Giardinaggio > Tagliasiepi e soffiatori',                TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'giardinaggio' LIMIT 1), 'giardinaggio/trivelle-motozappe-e-motocoltivatori',    'Trivelle, motozappe e motocoltivatori',    5, 2, 'Giardinaggio > Trivelle, motozappe e motocoltivatori',    TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'giardinaggio' LIMIT 1), 'giardinaggio/sementi-terricci-e-concimi',              'Sementi, terricci e concimi',              6, 2, 'Giardinaggio > Sementi, terricci e concimi',              TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'giardinaggio' LIMIT 1), 'giardinaggio/irrigazione-pompe-e-accessori-giardino',  'Irrigazione, pompe e accessori giardino',  7, 2, 'Giardinaggio > Irrigazione, pompe e accessori giardino',  TRUE)
ON CONFLICT (slug) DO UPDATE SET parent_id = EXCLUDED.parent_id, nome = EXCLUDED.nome, sort_order = EXCLUDED.sort_order, depth = EXCLUDED.depth, path = EXCLUDED.path, attiva = TRUE;

-- 4. Climatizzazione ed eventi
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'climatizzazione-ed-eventi' LIMIT 1), 'climatizzazione-ed-eventi/riscaldatori-e-generatori-di-aria-calda',    'Riscaldatori e generatori di aria calda',    1, 2, 'Climatizzazione ed eventi > Riscaldatori e generatori di aria calda',    TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'climatizzazione-ed-eventi' LIMIT 1), 'climatizzazione-ed-eventi/condizionatori-e-raffrescatori-portatili',    'Condizionatori e raffrescatori portatili',    2, 2, 'Climatizzazione ed eventi > Condizionatori e raffrescatori portatili',    TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'climatizzazione-ed-eventi' LIMIT 1), 'climatizzazione-ed-eventi/deumidificatori-ed-essiccatori-da-cantiere', 'Deumidificatori ed essiccatori da cantiere', 3, 2, 'Climatizzazione ed eventi > Deumidificatori ed essiccatori da cantiere', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'climatizzazione-ed-eventi' LIMIT 1), 'climatizzazione-ed-eventi/ventilatori-ed-estrattori-d-aria',            'Ventilatori ed estrattori d''aria',            4, 2, 'Climatizzazione ed eventi > Ventilatori ed estrattori d''aria',            TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'climatizzazione-ed-eventi' LIMIT 1), 'climatizzazione-ed-eventi/gazebo-tendoni-e-coperture-eventi',         'Gazebo, tendoni e coperture eventi',         5, 2, 'Climatizzazione ed eventi > Gazebo, tendoni e coperture eventi',         TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'climatizzazione-ed-eventi' LIMIT 1), 'climatizzazione-ed-eventi/tavoli-sedie-transenne-e-allestimenti',     'Tavoli, sedie, transenne e allestimenti',     6, 2, 'Climatizzazione ed eventi > Tavoli, sedie, transenne e allestimenti',     TRUE)
ON CONFLICT (slug) DO UPDATE SET parent_id = EXCLUDED.parent_id, nome = EXCLUDED.nome, sort_order = EXCLUDED.sort_order, depth = EXCLUDED.depth, path = EXCLUDED.path, attiva = TRUE;

-- 5. Illuminazione e generatori
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'illuminazione-e-generatori' LIMIT 1), 'illuminazione-e-generatori/torri-faro-e-fari-da-cantiere-led',                  'Torri faro e fari da cantiere LED',                  1, 2, 'Illuminazione e generatori > Torri faro e fari da cantiere LED',                  TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'illuminazione-e-generatori' LIMIT 1), 'illuminazione-e-generatori/gruppi-elettrogeni-silenziosi-e-portatili',          'Gruppi elettrogeni silenziati e portatili',          2, 2, 'Illuminazione e generatori > Gruppi elettrogeni silenziati e portatili',          TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'illuminazione-e-generatori' LIMIT 1), 'illuminazione-e-generatori/caricabatterie-avviatori-e-power-station',           'Caricabatterie, avviatori e power station',           3, 2, 'Illuminazione e generatori > Caricabatterie, avviatori e power station',           TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'illuminazione-e-generatori' LIMIT 1), 'illuminazione-e-generatori/quadri-elettrici-da-cantiere-e-prolunghe-industriali', 'Quadri elettrici da cantiere e prolunghe industriali', 4, 2, 'Illuminazione e generatori > Quadri elettrici da cantiere e prolunghe industriali', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'illuminazione-e-generatori' LIMIT 1), 'illuminazione-e-generatori/compressori-d-aria-e-utensili-pneumatici',           'Compressori d''aria e utensili pneumatici',           5, 2, 'Illuminazione e generatori > Compressori d''aria e utensili pneumatici',           TRUE)
ON CONFLICT (slug) DO UPDATE SET parent_id = EXCLUDED.parent_id, nome = EXCLUDED.nome, sort_order = EXCLUDED.sort_order, depth = EXCLUDED.depth, path = EXCLUDED.path, attiva = TRUE;

-- 6. Pulizia
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'pulizia' LIMIT 1), 'pulizia/idropulitrici-ad-acqua-fredda-e-calda',    'Idropulitrici ad acqua fredda e calda',    1, 2, 'Pulizia > Idropulitrici ad acqua fredda e calda',    TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'pulizia' LIMIT 1), 'pulizia/lavasciuga-pavimenti',                     'Lavasciuga pavimenti',                     2, 2, 'Pulizia > Lavasciuga pavimenti',                     TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'pulizia' LIMIT 1), 'pulizia/monospazzole-e-lucidatrici',               'Monospazzole e lucidatrici',               3, 2, 'Pulizia > Monospazzole e lucidatrici',               TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'pulizia' LIMIT 1), 'pulizia/aspiratori-industriali',                   'Aspiratori industriali',                   4, 2, 'Pulizia > Aspiratori industriali',                   TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'pulizia' LIMIT 1), 'pulizia/spazzatrici-meccaniche-e-motorizzate',     'Spazzatrici meccaniche e motorizzate',     5, 2, 'Pulizia > Spazzatrici meccaniche e motorizzate',     TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'pulizia' LIMIT 1), 'pulizia/generatori-di-vapore-e-sanificazione',     'Generatori di vapore e sanificazione',     6, 2, 'Pulizia > Generatori di vapore e sanificazione',     TRUE)
ON CONFLICT (slug) DO UPDATE SET parent_id = EXCLUDED.parent_id, nome = EXCLUDED.nome, sort_order = EXCLUDED.sort_order, depth = EXCLUDED.depth, path = EXCLUDED.path, attiva = TRUE;

-- 7. Autonoleggio
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'autonoleggio' LIMIT 1), 'autonoleggio/furgoni-chiusi',                   'Furgoni chiusi',                   1, 2, 'Autonoleggio > Furgoni chiusi',                   TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'autonoleggio' LIMIT 1), 'autonoleggio/furgoni-cassonati-e-ribaltabili',  'Furgoni cassonati e ribaltabili',  2, 2, 'Autonoleggio > Furgoni cassonati e ribaltabili',  TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'autonoleggio' LIMIT 1), 'autonoleggio/furgoni-con-sponda-idraulica',     'Furgoni con sponda idraulica',     3, 2, 'Autonoleggio > Furgoni con sponda idraulica',     TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'autonoleggio' LIMIT 1), 'autonoleggio/pulmini-9-posti',                  'Pulmini 9 posti',                  4, 2, 'Autonoleggio > Pulmini 9 posti',                  TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'autonoleggio' LIMIT 1), 'autonoleggio/autovetture-e-veicoli-commerciali', 'Autovetture e veicoli commerciali', 5, 2, 'Autonoleggio > Autovetture e veicoli commerciali', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'autonoleggio' LIMIT 1), 'autonoleggio/rimorchi-e-carrelli-appendice',    'Rimorchi e carrelli appendice',    6, 2, 'Autonoleggio > Rimorchi e carrelli appendice',    TRUE)
ON CONFLICT (slug) DO UPDATE SET parent_id = EXCLUDED.parent_id, nome = EXCLUDED.nome, sort_order = EXCLUDED.sort_order, depth = EXCLUDED.depth, path = EXCLUDED.path, attiva = TRUE;

-- 8. Vendita & Usato
INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
VALUES
  ((SELECT id FROM categorie_prodotti WHERE slug = 'vendita-usato' LIMIT 1), 'vendita-usato/mezzi-e-macchinari-ex-noleggio',                   'Mezzi e macchinari ex-noleggio',                   1, 2, 'Vendita & Usato > Mezzi e macchinari ex-noleggio',                   TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'vendita-usato' LIMIT 1), 'vendita-usato/attrezzature-edili-usate-e-nuove',                'Attrezzature edili usate e nuove',                2, 2, 'Vendita & Usato > Attrezzature edili usate e nuove',                TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'vendita-usato' LIMIT 1), 'vendita-usato/macchine-movimento-terra-e-sollevamento-in-vendita', 'Macchine movimento terra e sollevamento in vendita', 3, 2, 'Vendita & Usato > Macchine movimento terra e sollevamento in vendita', TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'vendita-usato' LIMIT 1), 'vendita-usato/attrezzature-giardinaggio-e-pulizia-in-vendita',  'Attrezzature giardinaggio e pulizia in vendita',  4, 2, 'Vendita & Usato > Attrezzature giardinaggio e pulizia in vendita',  TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'vendita-usato' LIMIT 1), 'vendita-usato/veicoli-commerciali-e-furgoni-usati',             'Veicoli commerciali e furgoni usati',             5, 2, 'Vendita & Usato > Veicoli commerciali e furgoni usati',             TRUE),
  ((SELECT id FROM categorie_prodotti WHERE slug = 'vendita-usato' LIMIT 1), 'vendita-usato/ricambi-accessori-e-stock-materiali',             'Ricambi, accessori e stock materiali',             6, 2, 'Vendita & Usato > Ricambi, accessori e stock materiali',             TRUE)
ON CONFLICT (slug) DO UPDATE SET parent_id = EXCLUDED.parent_id, nome = EXCLUDED.nome, sort_order = EXCLUDED.sort_order, depth = EXCLUDED.depth, path = EXCLUDED.path, attiva = TRUE;

UPDATE categorie_prodotti
SET attiva = FALSE
WHERE slug NOT IN (
  'edilizia', 'movimentazione', 'giardinaggio', 'climatizzazione-ed-eventi',
  'illuminazione-e-generatori', 'pulizia', 'autonoleggio', 'vendita-usato'
)
AND path NOT LIKE 'Edilizia > %'
AND path NOT LIKE 'Movimentazione > %'
AND path NOT LIKE 'Giardinaggio > %'
AND path NOT LIKE 'Climatizzazione ed eventi > %'
AND path NOT LIKE 'Illuminazione e generatori > %'
AND path NOT LIKE 'Pulizia > %'
AND path NOT LIKE 'Autonoleggio > %'
AND path NOT LIKE 'Vendita & Usato > %';

COMMIT;
