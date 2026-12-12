import { route } from "../routes.js";
import { json, getBody, badRequest, requireId } from "../lib.js";
import { hasPermission, getMemberFromRequest } from "../auth.js";
import { validate, validationError } from "../validate.js";
import { resolveRecipients } from "./resources.js";
import { isHttpUrl, normalizeQuiz, parseQuiz, messageText, MESSAGE_ERROR } from "../courses.js";

// ========================================
// FORMATION — gestion des cours (pasteurs et admins)
// Écritures couvertes par RBAC_GUARDS ; les GET vérifient la permission ici.
// ========================================

const forbidden = () => json({ error: "Forbidden" }, 403);
const notFound = (msg = "Cours introuvable") => json({ error: msg }, 404);
const canManage = (request, env) => hasPermission(request, env, "manage_courses");

const getCourse = (env, id) =>
  env.DB.prepare("SELECT * FROM courses WHERE id = ?").bind(id).first();

const withQuiz = (lesson) => ({ ...lesson, quiz: parseQuiz(lesson.quiz) });

const COURSE_SCHEMA = {
  title: { type: "string", maxLength: 200 },
  description: { type: "string", maxLength: 5000 },
  published: { type: "boolean" },
  self_enroll: { type: "boolean" },
};

const LESSON_SCHEMA = {
  title: { type: "string", maxLength: 200 },
  video_url: { type: "string", maxLength: 2000 },
  content: { type: "string", maxLength: 50000 },
  pass_score: { type: "integer", min: 1, max: 100 },
};

// Colonnes à écrire à partir d'un corps de requête. Renvoie { columns } ou { response }.
function courseColumns(body) {
  const errs = validate(COURSE_SCHEMA, body);
  if (errs) return { response: validationError(errs) };
  const columns = {};
  if ("title" in body) {
    columns.title = (body.title || "").trim();
    if (!columns.title) return { response: badRequest("Le titre est requis") };
  }
  if ("description" in body) columns.description = body.description || null;
  for (const k of ["published", "self_enroll"]) if (k in body) columns[k] = body[k] ? 1 : 0;
  return { columns };
}

function lessonColumns(body) {
  const errs = validate(LESSON_SCHEMA, body);
  if (errs) return { response: validationError(errs) };
  const columns = {};
  if ("title" in body) {
    columns.title = (body.title || "").trim();
    if (!columns.title) return { response: badRequest("Le titre est requis") };
  }
  if ("video_url" in body) {
    columns.video_url = (body.video_url || "").trim() || null;
    if (columns.video_url && !isHttpUrl(columns.video_url))
      return { response: badRequest("Le lien de la vidéo doit commencer par https://") };
  }
  if ("content" in body) columns.content = body.content || null;
  if (body.pass_score != null) columns.pass_score = body.pass_score;
  if ("quiz" in body) {
    const { quiz, error } = normalizeQuiz(body.quiz);
    if (error) return { response: badRequest(error) };
    columns.quiz = quiz.length ? JSON.stringify(quiz) : null;
  }
  return { columns };
}

async function update(env, table, id, columns) {
  const keys = Object.keys(columns);
  return env.DB.prepare(
    `UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = datetime('now') WHERE id = ?`,
  )
    .bind(...Object.values(columns), id)
    .run();
}

export const coursesRoutes = [
  route("GET", "/api/courses", async (request, env) => {
    if (!(await canManage(request, env))) return forbidden();
    const rows = await env.DB.prepare(
      `WITH lessons AS (SELECT course_id, COUNT(*) AS n FROM course_lessons GROUP BY course_id),
       done AS (
         SELECT l.course_id, p.member_id, COUNT(*) AS n FROM lesson_progress p
         JOIN course_lessons l ON l.id = p.lesson_id
         WHERE p.completed_at IS NOT NULL GROUP BY l.course_id, p.member_id)
       SELECT c.*, COALESCE(lessons.n, 0) AS lesson_count,
         COUNT(e.id) AS learner_count,
         COALESCE(SUM(CASE WHEN done.n >= lessons.n THEN 1 ELSE 0 END), 0) AS finished_count
       FROM courses c
       LEFT JOIN lessons ON lessons.course_id = c.id
       LEFT JOIN course_enrollments e ON e.course_id = c.id
       LEFT JOIN done ON done.course_id = c.id AND done.member_id = e.member_id
       GROUP BY c.id ORDER BY c.created_at DESC, c.id DESC`,
    ).all();
    return json({ data: rows.results });
  }),

  // Vue d'ensemble : une ligne par inscription à un cours publié. Les brouillons
  // sont exclus, personne ne peut y avancer.
  route("GET", "/api/course-learners", async (request, env) => {
    if (!(await canManage(request, env))) return forbidden();
    const rows = await env.DB.prepare(
      `SELECT e.member_id, m.first_name, m.last_name, m.email, e.course_id, c.title AS course_title,
         e.enrolled_at, e.last_seen_at,
         (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count,
         (SELECT COUNT(*) FROM lesson_progress p JOIN course_lessons l ON l.id = p.lesson_id
          WHERE l.course_id = c.id AND p.member_id = e.member_id AND p.completed_at IS NOT NULL) AS done_count
       FROM course_enrollments e
       JOIN courses c ON c.id = e.course_id AND c.published = 1
       JOIN members m ON m.id = e.member_id
       ORDER BY m.first_name, m.last_name, m.id, c.title`,
    ).all();
    return json({ data: rows.results });
  }),

  route("POST", "/api/courses", async (request, env) => {
    const member = await getMemberFromRequest(request, env);
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const { columns, response } = courseColumns({ ...body, title: body.title ?? "" });
    if (response) return response;
    const res = await env.DB.prepare(
      "INSERT INTO courses (title, description, published, self_enroll, created_by) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(columns.title, columns.description ?? null, columns.published ?? 0, columns.self_enroll ?? 0, member.id)
      .run();
    return json(await getCourse(env, res.meta.last_row_id), 201);
  }),

  route("GET", "/api/courses/:id", async (request, env, params) => {
    if (!(await canManage(request, env))) return forbidden();
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const course = await getCourse(env, id);
    if (!course) return notFound();
    const lessons = await env.DB.prepare(
      "SELECT * FROM course_lessons WHERE course_id = ? ORDER BY position, id",
    )
      .bind(id)
      .all();
    return json({ ...course, lessons: lessons.results.map(withQuiz) });
  }),

  route("PUT", "/api/courses/:id", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const { columns, response } = courseColumns(body);
    if (response) return response;
    if (!Object.keys(columns).length) return badRequest("Aucun champ à mettre à jour");
    const res = await update(env, "courses", id, columns);
    if (!res.meta.changes) return notFound();
    return json(await getCourse(env, id));
  }),

  route("DELETE", "/api/courses/:id", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    if (!(await getCourse(env, id))) return notFound();
    // Suppressions explicites : indépendant du pragma foreign_keys
    await env.DB.batch([
      env.DB.prepare("DELETE FROM lesson_messages WHERE lesson_id IN (SELECT id FROM course_lessons WHERE course_id = ?)").bind(id),
      env.DB.prepare("DELETE FROM lesson_progress WHERE lesson_id IN (SELECT id FROM course_lessons WHERE course_id = ?)").bind(id),
      env.DB.prepare("DELETE FROM course_enrollments WHERE course_id = ?").bind(id),
      env.DB.prepare("DELETE FROM course_lessons WHERE course_id = ?").bind(id),
      env.DB.prepare("DELETE FROM courses WHERE id = ?").bind(id),
    ]);
    return json({ success: true });
  }),

  // ---------- Leçons ----------
  route("POST", "/api/courses/:id/lessons", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const { columns, response } = lessonColumns({ ...body, title: body.title ?? "" });
    if (response) return response;
    if (!(await getCourse(env, id))) return notFound();
    const res = await env.DB.prepare(
      `INSERT INTO course_lessons (course_id, position, title, video_url, content, quiz, pass_score)
       VALUES (?, (SELECT COALESCE(MAX(position), 0) + 1 FROM course_lessons WHERE course_id = ?), ?, ?, ?, ?, ?)`,
    )
      .bind(id, id, columns.title, columns.video_url ?? null, columns.content ?? null, columns.quiz ?? null, columns.pass_score ?? 70)
      .run();
    const created = await env.DB.prepare("SELECT * FROM course_lessons WHERE id = ?")
      .bind(res.meta.last_row_id)
      .first();
    return json(withQuiz(created), 201);
  }),

  route("PUT", "/api/courses/:id/lesson-order", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    const ids = body?.lesson_ids;
    const rows = await env.DB.prepare("SELECT id FROM course_lessons WHERE course_id = ?").bind(id).all();
    const known = new Set(rows.results.map((r) => r.id));
    // La liste doit contenir exactement les leçons du cours, une fois chacune.
    if (!Array.isArray(ids) || ids.length !== known.size || new Set(ids).size !== known.size || !ids.every((i) => known.has(i)))
      return badRequest("La liste des leçons ne correspond pas au cours");
    if (ids.length)
      await env.DB.batch(
        ids.map((lessonId, i) =>
          env.DB.prepare("UPDATE course_lessons SET position = ? WHERE id = ?").bind(i + 1, lessonId),
        ),
      );
    return json({ success: true });
  }),

  route("PUT", "/api/course-lessons/:id", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const { columns, response } = lessonColumns(body);
    if (response) return response;
    if (!Object.keys(columns).length) return badRequest("Aucun champ à mettre à jour");
    const res = await update(env, "course_lessons", id, columns);
    if (!res.meta.changes) return notFound("Leçon introuvable");
    const lesson = await env.DB.prepare("SELECT * FROM course_lessons WHERE id = ?").bind(id).first();
    return json(withQuiz(lesson));
  }),

  route("DELETE", "/api/course-lessons/:id", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const [, , res] = await env.DB.batch([
      env.DB.prepare("DELETE FROM lesson_messages WHERE lesson_id = ?").bind(id),
      env.DB.prepare("DELETE FROM lesson_progress WHERE lesson_id = ?").bind(id),
      env.DB.prepare("DELETE FROM course_lessons WHERE id = ?").bind(id),
    ]);
    if (!res.meta.changes) return notFound("Leçon introuvable");
    return json({ success: true });
  }),

  // ---------- Apprenants ----------
  route("GET", "/api/courses/:id/learners", async (request, env, params) => {
    if (!(await canManage(request, env))) return forbidden();
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    if (!(await getCourse(env, id))) return notFound();
    const lessons = await env.DB.prepare(
      "SELECT id, title, (quiz IS NOT NULL) AS has_quiz FROM course_lessons WHERE course_id = ? ORDER BY position, id",
    )
      .bind(id)
      .all();
    const learners = await env.DB.prepare(
      `SELECT e.member_id, e.enrolled_at, e.last_seen_at, m.first_name, m.last_name
       FROM course_enrollments e JOIN members m ON m.id = e.member_id
       WHERE e.course_id = ? ORDER BY m.first_name, m.last_name`,
    )
      .bind(id)
      .all();
    const progress = await env.DB.prepare(
      `SELECT p.member_id, p.lesson_id, p.attempts, p.best_score, p.completed_at
       FROM lesson_progress p JOIN course_lessons l ON l.id = p.lesson_id WHERE l.course_id = ?`,
    )
      .bind(id)
      .all();
    const byMember = new Map();
    for (const { member_id, ...p } of progress.results) {
      if (!byMember.has(member_id)) byMember.set(member_id, []);
      byMember.get(member_id).push(p);
    }
    return json({
      lessons: lessons.results,
      learners: learners.results.map((l) => ({ ...l, progress: byMember.get(l.member_id) || [] })),
    });
  }),

  // Même ciblage que les ressources : membres choisis, équipe, groupe ou tous.
  route("POST", "/api/courses/:id/learners", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate({ target_type: { type: "string", enum: ["members", "team", "house_group", "all"] } }, body);
    if (errs) return validationError(errs);
    if (!(await getCourse(env, id))) return notFound();
    const { ids, error } = await resolveRecipients(env, body);
    if (error) return badRequest(error);
    if (!ids.length) return badRequest("Aucun membre trouvé");
    const member = await getMemberFromRequest(request, env);
    const results = await env.DB.batch(
      [...new Set(ids)].map((mid) =>
        // SELECT plutôt que VALUES : un identifiant inconnu est ignoré
        env.DB.prepare(
          "INSERT OR IGNORE INTO course_enrollments (course_id, member_id, enrolled_by) SELECT ?, id, ? FROM members WHERE id = ?",
        ).bind(id, member.id, mid),
      ),
    );
    return json({ added: results.reduce((n, r) => n + r.meta.changes, 0) }, 201);
  }),

  // La progression est conservée : une réinscription la retrouve.
  route("DELETE", "/api/courses/:id/learners/:memberId", async (request, env, params) => {
    const id = requireId({ id: params.id });
    const memberId = requireId({ id: params.memberId });
    if (!id || !memberId) return badRequest("ID invalide");
    const res = await env.DB.prepare("DELETE FROM course_enrollments WHERE course_id = ? AND member_id = ?")
      .bind(id, memberId)
      .run();
    if (!res.meta.changes) return notFound("Inscription introuvable");
    return json({ success: true });
  }),

  // ---------- Questions ----------
  // Un fil par leçon et par apprenant, ceux qui attendent une réponse d'abord.
  route("GET", "/api/course-messages", async (request, env) => {
    if (!(await canManage(request, env))) return forbidden();
    const rows = await env.DB.prepare(
      `SELECT lm.id, lm.lesson_id, lm.member_id, lm.body, lm.created_at, (lm.author_id IS lm.member_id) AS from_learner,
         a.first_name AS author, m.first_name, m.last_name, l.title AS lesson_title, l.course_id, c.title AS course_title
       FROM lesson_messages lm
       JOIN members m ON m.id = lm.member_id
       JOIN course_lessons l ON l.id = lm.lesson_id
       JOIN courses c ON c.id = l.course_id
       LEFT JOIN members a ON a.id = lm.author_id
       ORDER BY lm.id`,
    ).all();
    const threads = new Map();
    for (const { id, body, created_at, author, from_learner, ...thread } of rows.results) {
      const key = `${thread.lesson_id}-${thread.member_id}`;
      if (!threads.has(key)) threads.set(key, { ...thread, messages: [] });
      const t = threads.get(key);
      t.messages.push({ id, body, created_at, author, from_learner: !!from_learner });
      t.waiting = !!from_learner;
      t.last_id = id;
    }
    // Les questions : la plus ancienne d'abord. Les fils traités : le plus récent.
    const data = [...threads.values()].sort(
      (a, b) => b.waiting - a.waiting || (a.waiting ? a.last_id - b.last_id : b.last_id - a.last_id),
    );
    return json({ data, waiting: data.filter((t) => t.waiting).length });
  }),

  route("POST", "/api/course-lessons/:id/messages", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    const text = messageText(body);
    if (!text) return badRequest(MESSAGE_ERROR);
    const asked = await env.DB.prepare("SELECT 1 FROM lesson_messages WHERE lesson_id = ? AND member_id = ? LIMIT 1")
      .bind(id, Number.isInteger(body.member_id) ? body.member_id : 0)
      .first();
    if (!asked) return notFound("Question introuvable");
    const member = await getMemberFromRequest(request, env);
    await env.DB.prepare("INSERT INTO lesson_messages (lesson_id, member_id, author_id, body) VALUES (?, ?, ?, ?)")
      .bind(id, body.member_id, member.id, text)
      .run();
    return json({ success: true }, 201);
  }),
];
