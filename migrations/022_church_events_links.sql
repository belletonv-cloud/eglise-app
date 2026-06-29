-- Migration 022: add link / ticket_url / emoji columns to church_events
--
-- Le code backend (src/routes/events.js — POST et PUT /api/church-events)
-- écrit déjà ces trois colonnes, mais elles n'existaient pas dans la table D1
-- déployée. Résultat : toute création / édition d'événement depuis l'admin
-- échouait avec « no such column ». Cette migration aligne le schéma sur le code.
--
-- link        : lien externe (page de l'événement)
-- ticket_url  : lien billetterie
-- emoji       : emoji décoratif affiché dans l'agenda / les pastilles
ALTER TABLE church_events ADD COLUMN link TEXT DEFAULT NULL;
ALTER TABLE church_events ADD COLUMN ticket_url TEXT DEFAULT NULL;
ALTER TABLE church_events ADD COLUMN emoji TEXT DEFAULT NULL;
