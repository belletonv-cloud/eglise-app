-- Migration 023 : espace membre — ressources partagées, participants événements,
-- demandes de participation / candidatures.
-- Application MANUELLE (jamais `wrangler d1 migrations apply` — tracking désynchronisé) :
--   npx wrangler d1 execute DB --local  --file=migrations/023_member_space.sql
--   npx wrangler d1 execute DB --remote --file=migrations/023_member_space.sql

-- Ressources partagées par un admin/prédicateur vers des membres.
CREATE TABLE IF NOT EXISTS resources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  url TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT 'members', -- 'members' | 'team' | 'house_group' | 'all'
  target_id INTEGER,                           -- team_id ou group_id selon target_type (affichage)
  expires_at TEXT,                             -- date ISO optionnelle ; NULL = jamais
  created_by INTEGER REFERENCES members(id),
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Destinataires matérialisés à la création (pattern message_recipients).
-- Snapshot volontaire : un membre ajouté à l'équipe après le partage ne reçoit pas
-- rétroactivement la ressource (le "X/Y consultés" a besoin d'un Y fixe).
CREATE TABLE IF NOT EXISTS resource_recipients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  first_accessed_at TEXT,                      -- NULL = jamais consulté
  last_accessed_at TEXT,
  access_count INTEGER NOT NULL DEFAULT 0,
  digested_at TEXT,                            -- NULL + first_accessed_at NOT NULL = à inclure dans le digest quotidien
  UNIQUE(resource_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_rr_member ON resource_recipients(member_id);
CREATE INDEX IF NOT EXISTS idx_rr_digest ON resource_recipients(digested_at) WHERE first_accessed_at IS NOT NULL;

-- Participants aux événements (church_events, table présente uniquement sur la D1
-- distante — pas de FK possible sur event_id).
CREATE TABLE IF NOT EXISTS church_event_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  occurrence_date TEXT,                        -- NULL = événement ponctuel / toutes occurrences
  attendance_status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'present' | 'absent' | 'maybe'
  added_by INTEGER REFERENCES members(id),
  responded_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cep_unique ON church_event_participants(event_id, member_id, COALESCE(occurrence_date, ''));
CREATE INDEX IF NOT EXISTS idx_cep_member ON church_event_participants(member_id);
CREATE INDEX IF NOT EXISTS idx_cep_event ON church_event_participants(event_id);

-- Demandes de participation : admin→membre ('admin_request', le membre répond)
-- et candidatures membre→admin ('candidacy', l'admin répond).
-- position_key/position_label sont dénormalisés : les postes vivent dans un bloc
-- CMS Firestore (site public), pas en D1.
CREATE TABLE IF NOT EXISTS participation_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('admin_request','candidacy')),
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_by INTEGER REFERENCES members(id),
  message TEXT,
  position_key TEXT,
  position_label TEXT,
  event_id INTEGER,
  event_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  response_note TEXT,
  responded_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pr_member_status ON participation_requests(member_id, status);
CREATE INDEX IF NOT EXISTS idx_pr_kind_status ON participation_requests(kind, status);
