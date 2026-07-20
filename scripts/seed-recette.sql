-- Seed de démonstration pour la D1 RECETTE (eglise-db-recette) — JAMAIS la prod.
-- Emails en @example.test (non routables) : aucun envoi réel possible même avec Resend.
-- À exécuter APRÈS le bootstrap schéma (schema.sql + migrations + colonne members.role).
--   wrangler d1 execute DB --env recette --remote --file=scripts/seed-recette.sql
-- Rejouable sur une base fraîche ; les UNIQUE protègent des doublons.

-- ── Membres (rôles variés pour tester les permissions) ────────────────────
INSERT OR IGNORE INTO members (id, first_name, last_name, email, phone, membership_type, role) VALUES
  (1,  'Victor',   'Belleton',  'admin@example.test',        '0600000001', 'staff',  'admin'),
  (2,  'Sophie',   'Leroy',     'editor@example.test',       '0600000002', 'member', 'editor'),
  (3,  'Marc',     'Dubois',    'music@example.test',        '0600000003', 'member', 'music_director'),
  (4,  'Élodie',   'Martin',    'scheduler@example.test',    '0600000004', 'member', 'scheduler'),
  (5,  'Julien',   'Moreau',    'tech@example.test',         '0600000005', 'member', 'tech_director'),
  (6,  'Claire',   'Petit',     'claire@example.test',       '0600000006', 'member', 'member'),
  (7,  'Thomas',   'Girard',    'thomas@example.test',       '0600000007', 'member', 'member'),
  (8,  'Laura',    'Roux',      'laura@example.test',        '0600000008', 'member', 'volunteer'),
  (9,  'Nicolas',  'Fontaine',  'nicolas@example.test',      '0600000009', 'member', 'member'),
  (10, 'Emma',     'Chevalier', 'emma@example.test',         '0600000010', 'member', 'volunteer'),
  (11, 'Hugo',     'Garnier',   'hugo@example.test',         '0600000011', 'guest',  'viewer'),
  (12, 'Léa',      'Faure',     'lea@example.test',          '0600000012', 'member', 'member'),
  (13, 'Antoine',  'Blanc',     'antoine@example.test',      '0600000013', 'member', 'member'),
  (14, 'Manon',    'Guerin',    'manon@example.test',        '0600000014', 'member', 'member'),
  (15, 'Paul',     'Robin',     'paul@example.test',         '0600000015', 'inactive','member');

-- ── Équipes / ministères ──────────────────────────────────────────────────
INSERT OR IGNORE INTO teams (id, name, description, service_type) VALUES
  (1, 'Louange',   'Chant et musique du culte',      'Contemporary'),
  (2, 'Technique', 'Son, lumière, vidéo',            'Contemporary'),
  (3, 'Accueil',   'Accueil et hospitalité',         'Traditional');

INSERT OR IGNORE INTO team_members (team_id, member_id, position) VALUES
  (1, 3, 'leader'), (1, 6, 'chant'), (1, 7, 'clavier'), (1, 12, 'chant'),
  (2, 5, 'leader'), (2, 9, 'son'), (2, 13, 'video'),
  (3, 4, 'leader'), (3, 8, 'accueil'), (3, 10, 'accueil'), (3, 14, 'accueil');

-- ── Groupes de maison ─────────────────────────────────────────────────────
INSERT OR IGNORE INTO house_groups (id, name, description, leader_id, meeting_day, meeting_time, location) VALUES
  (1, 'Groupe Centre', 'Étude biblique hebdomadaire', 2, 'Mardi', '20:00', 'Morlaix centre'),
  (2, 'Groupe Ouest',  'Partage et prière',           4, 'Jeudi', '19:30', 'Saint-Martin');

INSERT OR IGNORE INTO group_members (group_id, member_id, role) VALUES
  (1, 2, 'leader'), (1, 6, 'member'), (1, 7, 'member'), (1, 11, 'member'),
  (2, 4, 'leader'), (2, 8, 'member'), (2, 10, 'member'), (2, 12, 'member'), (2, 14, 'member');

-- ── Types de service + plans (pour tester Réservations) ───────────────────
INSERT OR IGNORE INTO service_types (id, name, recurrence) VALUES
  (1, 'Culte du dimanche', 'weekly'),
  (2, 'Réunion de prière', 'weekly');

INSERT OR IGNORE INTO plans (id, service_type_id, date, time, theme, status) VALUES
  (1, 1, date('now', '-7 days'),  '10:00', 'La grâce',          'completed'),
  (2, 1, date('now', '+3 days'),  '10:00', 'L''espérance',      'planned'),
  (3, 1, date('now', '+10 days'), '10:00', 'La foi en action',  'planned'),
  (4, 2, date('now', '+2 days'),  '20:00', 'Prière collective',  'planned');

INSERT OR IGNORE INTO scheduled_people (plan_id, member_id, team_id, position, status) VALUES
  (2, 3, 1, 'leader', 'confirmed'),
  (2, 6, 1, 'chant',  'pending'),
  (2, 7, 1, 'clavier','confirmed'),
  (2, 5, 2, 'leader', 'confirmed'),
  (2, 9, 2, 'son',    'declined'),
  (3, 3, 1, 'leader', 'pending'),
  (3, 12, 1, 'chant', 'pending'),
  (3, 5, 2, 'leader', 'pending');

-- ── Événements publics (church_events, table hors schema.sql) ─────────────
INSERT OR IGNORE INTO church_events (id, title, description, location, start_date, start_time, repeat_period, status, source) VALUES
  (1, 'Culte du dimanche', 'Célébration hebdomadaire', 'Morlaix', date('now', 'weekday 0'), '10:00', 'week', 'active', 'cieuxouverts.bzh'),
  (2, 'Soirée louange',    'Temps de louange prolongé', 'Morlaix', date('now', '+14 days'), '19:30', NULL,   'active', 'cieuxouverts.bzh');
