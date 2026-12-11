-- Migration 025 : formation — cours, leçons (vidéo + texte + quiz), inscriptions
-- et progression des apprenants. (024 est pris par la branche recette-refonte.)
-- Rejouable. À appliquer AVANT de déployer le code de la formation, avec
-- --remote (ou dans la console D1), et --local pour le développement. Jamais
-- `wrangler d1 migrations apply`, dont le suivi est désynchronisé :
--   npx wrangler d1 execute eglise-db --remote --file=migrations/025_formation.sql

CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  self_enroll INTEGER NOT NULL DEFAULT 0,      -- 1 = tout membre peut s'inscrire seul
  created_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS course_lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  video_url TEXT,
  content TEXT,
  quiz TEXT,                                   -- JSON [{question, choices[], answer, explanation}]
  pass_score INTEGER NOT NULL DEFAULT 70,      -- % de bonnes réponses pour valider
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cl_course ON course_lessons(course_id, position);

CREATE TABLE IF NOT EXISTS course_enrollments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  enrolled_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
  enrolled_at TEXT DEFAULT (datetime('now')),
  last_seen_at TEXT,                           -- dernière ouverture du cours
  UNIQUE(course_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_ce_member ON course_enrollments(member_id);

CREATE TABLE IF NOT EXISTS lesson_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id INTEGER NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  attempts INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER,                          -- % ; NULL = leçon sans quiz
  completed_at TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(lesson_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_lp_member ON lesson_progress(member_id);
