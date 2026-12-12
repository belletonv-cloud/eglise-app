// Démarre l'app entière en local avec les données de démonstration :
//   npm run demo:formation   puis ouvrir http://localhost:5173/formation?demo=1
// La base est recréée à chaque démarrage, dans un dossier temporaire. Rien ne
// touche la production : wrangler reste en mode --local.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { churchEvents, courses, houseGroup, members, questions, team } from "./demo-data.mjs";

const frontend = fileURLToPath(new URL("..", import.meta.url));
const root = join(frontend, "..");
const wrangler = join(root, "node_modules/.bin/wrangler");
const state = mkdtempSync(join(tmpdir(), "formation-"));
const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };

// Une première commande suffit à créer le fichier SQLite de la base locale.
execFileSync(wrangler, ["d1", "execute", "eglise-db", "--local", "--persist-to", state, "--command", "SELECT 1"], { cwd: root, env, stdio: "ignore" });
const file = readdirSync(state, { recursive: true }).map(String).find((f) => f.endsWith(".sqlite") && !f.includes("metadata"));
const db = new DatabaseSync(join(state, file));

// schema.sql et les migrations se recouvrent (colonnes en double, tables
// absentes) : chaque instruction est jouée seule, et celles-là sont ignorées.
const files = ["schema.sql", ...readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort().map((f) => `migrations/${f}`)];
for (const f of files) {
  for (const sql of readFileSync(join(root, f), "utf8").replace(/--.*$/gm, "").split(";")) {
    try {
      if (sql.trim()) db.exec(sql);
    } catch (e) {
      if (/02[56]_formation/.test(f) || !/duplicate column|already exists|no such table/.test(e.message)) throw e;
    }
  }
}
// Présents en production, mais dans aucun de ces fichiers.
db.exec(`ALTER TABLE members ADD COLUMN role TEXT DEFAULT 'member';
  CREATE TABLE IF NOT EXISTS member_exceptions (id INTEGER PRIMARY KEY, member_id INTEGER, permission TEXT, granted INTEGER, created_at TEXT);
  CREATE TABLE IF NOT EXISTS church_events (id INTEGER PRIMARY KEY AUTOINCREMENT, pco_id TEXT, title TEXT NOT NULL, description TEXT, location TEXT, start_date TEXT NOT NULL, start_time TEXT, end_date TEXT, end_time TEXT, color TEXT, repeat_period TEXT, image_url TEXT, rsvp_enabled INTEGER DEFAULT 0, source TEXT DEFAULT 'cieuxouverts.bzh', created_at TEXT DEFAULT (datetime('now')), status TEXT DEFAULT 'active', link TEXT DEFAULT NULL, ticket_url TEXT DEFAULT NULL, emoji TEXT DEFAULT NULL);
  CREATE TABLE IF NOT EXISTS church_event_exceptions (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id INTEGER REFERENCES church_events(id), exception_date TEXT, type TEXT NOT NULL, new_date TEXT, new_repeat_period TEXT, reason TEXT, created_at TEXT DEFAULT (datetime('now')));`);

const insert = (table, row) => {
  const keys = Object.keys(row);
  return Number(db.prepare(`INSERT INTO ${table} (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`).run(...Object.values(row)).lastInsertRowid);
};
const daysAgo = (n) => (n === null ? null : new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 19).replace("T", " "));

const ids = Object.fromEntries(members.map((m) => [m.email, insert("members", { ...m, membership_type: "member" })]));
const groupId = insert("house_groups", { name: houseGroup.name });
for (const e of houseGroup.emails) insert("group_members", { group_id: groupId, member_id: ids[e] });
insert("service_types", { name: "Culte du dimanche" });
const teamId = insert("teams", { name: team.name });
for (const e of team.emails) insert("team_members", { team_id: teamId, member_id: ids[e] });

for (const { lessons, learners, ...course } of courses) {
  const courseId = insert("courses", { ...course, created_by: ids["pasteur@demo.church"] });
  const lessonIds = lessons.map(({ quiz, ...l }, i) =>
    insert("course_lessons", { ...l, course_id: courseId, position: i + 1, video_url: l.video_url || null, quiz: quiz.length ? JSON.stringify(quiz) : null }),
  );
  for (const l of learners) {
    const member_id = ids[l.email];
    insert("course_enrollments", { course_id: courseId, member_id, enrolled_at: daysAgo(l.enrolled), last_seen_at: daysAgo(l.seen) });
    lessonIds.slice(0, l.done).forEach((lesson_id, i) => {
      const hasQuiz = lessons[i].quiz.length > 0;
      insert("lesson_progress", { lesson_id, member_id, attempts: hasQuiz ? 1 + (i % 2) : 0, best_score: hasQuiz ? 100 : null, completed_at: daysAgo(l.seen) });
    });
  }
}
for (const { lesson, learner, messages } of questions) {
  const lesson_id = db.prepare("SELECT id FROM course_lessons WHERE title = ?").get(lesson).id;
  for (const [author, body, days] of messages)
    insert("lesson_messages", { lesson_id, member_id: ids[learner], author_id: ids[author], body, created_at: daysAgo(days) });
}
// L'agenda partagé avec le site public (table créée hors migrations en production).
for (const { exceptions = [], ...ev } of churchEvents()) {
  const event_id = insert("church_events", ev);
  for (const ex of exceptions) insert("church_event_exceptions", { event_id, ...ex });
}
db.close();

const children = [
  spawn(wrangler, ["dev", "--local", "--persist-to", state, "--port", "8787", "--var", "DEMO_MODE:1"], { cwd: root, env, stdio: "inherit" }),
  spawn(join(frontend, "node_modules/.bin/vite"), ["--port", "5173", "--strictPort"], { cwd: frontend, stdio: "inherit" }),
];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill();
  rmSync(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  process.exit(code);
}
for (const c of children) c.on("exit", () => stop(1));
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
