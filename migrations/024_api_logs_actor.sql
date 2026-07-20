-- Migration 024 : attribution d'acteur dans les logs d'activité (api_logs).
-- Jusqu'ici api_logs enregistrait method/path/status/duration/error mais
-- jamais QUI avait fait la requête — inutilisable pour un audit de
-- responsabilité ("qui a supprimé ce membre ?"). Application MANUELLE :
--   wrangler d1 execute DB --local  --file=migrations/024_api_logs_actor.sql
--   wrangler d1 execute DB --remote --file=migrations/024_api_logs_actor.sql

ALTER TABLE api_logs ADD COLUMN member_id INTEGER;
ALTER TABLE api_logs ADD COLUMN actor_email TEXT;
CREATE INDEX IF NOT EXISTS idx_api_logs_member ON api_logs(member_id);
