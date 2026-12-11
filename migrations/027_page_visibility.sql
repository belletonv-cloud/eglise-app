-- Migration 027 : pages du menu que l'administrateur réserve à une partie des membres.
-- Rejouable. À appliquer AVANT de déployer le code :
--   npx wrangler d1 execute eglise-db --remote --file=migrations/027_page_visibility.sql
-- Une page absente de la table est visible par tout le monde.

CREATE TABLE IF NOT EXISTS page_visibility (
  path TEXT PRIMARY KEY,                                    -- adresse de la page, ex. /songs
  audience TEXT NOT NULL CHECK (audience IN ('leaders', 'admins')),
  updated_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
  updated_at TEXT DEFAULT (datetime('now'))
);
