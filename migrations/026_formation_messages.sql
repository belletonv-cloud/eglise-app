-- Migration 026 : questions des apprenants et réponses des pasteurs, par leçon.
-- Rejouable. À appliquer AVANT de déployer le code, après la 025 :
--   npx wrangler d1 execute eglise-db --remote --file=migrations/026_formation_messages.sql

CREATE TABLE IF NOT EXISTS lesson_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id INTEGER NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,  -- l'apprenant : un fil par leçon et par apprenant
  author_id INTEGER REFERENCES members(id) ON DELETE SET NULL,          -- l'apprenant, ou le pasteur qui répond
  body TEXT NOT NULL,
  read_at TEXT,                                                         -- lecture par l'apprenant d'une réponse
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_lm_thread ON lesson_messages(member_id, lesson_id);
CREATE INDEX IF NOT EXISTS idx_lm_lesson ON lesson_messages(lesson_id);
