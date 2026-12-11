-- ============================================================================
-- CasaLavoroPRO - Seed idempotente categoria "Corsi di formazione" e elenco corsi
--
-- Sicura su database Neon già popolati:
--   - Usa INSERT ... ON CONFLICT DO NOTHING (non sovrascrive né elimina dati)
--   - I corsi selezionati dalle aziende vengono salvati su aziende.categorie
--     ("Corsi di formazione") e aziende.sottocategorie (elenco corsi scelti).
-- ============================================================================

BEGIN;

INSERT INTO categorie_servizi (slug, nome, ordine, attiva)
VALUES ('corsi-di-formazione', 'Corsi di formazione', 11, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO sottocategorie_servizi (slug, categoria_slug, nome, ordine, attiva)
VALUES
  ('corsi-di-formazione-sicurezza-sul-lavoro-d-lgs-81-08', 'corsi-di-formazione', 'Sicurezza sul lavoro / D.Lgs. 81/08', 1, TRUE),
  ('corsi-di-formazione-primo-soccorso-e-antincendio', 'corsi-di-formazione', 'Primo soccorso e antincendio', 2, TRUE),
  ('corsi-di-formazione-abilitazione-uso-mezzi-e-macchine-operatrici', 'corsi-di-formazione', 'Abilitazione uso mezzi e macchine operatrici', 3, TRUE),
  ('corsi-di-formazione-ponteggi-e-lavori-in-quota', 'corsi-di-formazione', 'Ponteggi e lavori in quota', 4, TRUE),
  ('corsi-di-formazione-impiantistica-e-normative-tecniche', 'corsi-di-formazione', 'Impiantistica e normative tecniche', 5, TRUE),
  ('corsi-di-formazione-edilizia-e-posa-resine-cappotto', 'corsi-di-formazione', 'Edilizia e posa / resine / cappotto', 6, TRUE),
  ('corsi-di-formazione-aggiornamento-professionale', 'corsi-di-formazione', 'Aggiornamento professionale', 7, TRUE)
ON CONFLICT (slug) DO NOTHING;

COMMIT;
