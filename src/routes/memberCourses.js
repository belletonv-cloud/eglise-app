import { route } from "../routes.js";
import { json, getBody, badRequest, requireId } from "../lib.js";
import { getMemberFromRequest } from "../auth.js";
import { parseQuiz, gradeQuiz, messageText, MESSAGE_ERROR } from "../courses.js";

// ========================================
// FORMATION — vue apprenant (/api/member/*)
// Un apprenant n'accède qu'aux cours publiés où il est inscrit, et les bonnes
// réponses d'un quiz ne quittent jamais le serveur avant la réussite.
// ========================================

const unauthenticated = () => json({ error: "Not authenticated" }, 401);

// Leçon d'un cours publié auquel le membre est inscrit, sinon null.
function accessibleLesson(env, lessonId, memberId) {
  return env.DB.prepare(
    `SELECT l.* FROM course_lessons l
     JOIN courses c ON c.id = l.course_id AND c.published = 1
     JOIN course_enrollments e ON e.course_id = c.id AND e.member_id = ?
     WHERE l.id = ?`,
  )
    .bind(memberId, lessonId)
    .first();
}

export const memberCoursesRoutes = [
  // Mes cours + cours ouverts à l'inscription libre.
  route("GET", "/api/member/courses", async (request, env) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return unauthenticated();
    const rows = await env.DB.prepare(
      `SELECT c.id, c.title, c.description, (e.id IS NOT NULL) AS enrolled,
         (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count,
         (SELECT COUNT(*) FROM lesson_progress p JOIN course_lessons l ON l.id = p.lesson_id
          WHERE l.course_id = c.id AND p.member_id = ? AND p.completed_at IS NOT NULL) AS done_count
       FROM courses c
       LEFT JOIN course_enrollments e ON e.course_id = c.id AND e.member_id = ?
       WHERE c.published = 1 AND (e.id IS NOT NULL OR c.self_enroll = 1)
       ORDER BY enrolled DESC, c.created_at DESC, c.id DESC`,
    )
      .bind(member.id, member.id)
      .all();
    return json({ data: rows.results.map((r) => ({ ...r, enrolled: !!r.enrolled })) });
  }),

  route("POST", "/api/member/courses/:id/enroll", async (request, env, params) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return unauthenticated();
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const course = await env.DB.prepare(
      "SELECT id FROM courses WHERE id = ? AND published = 1 AND self_enroll = 1",
    )
      .bind(id)
      .first();
    if (!course) return json({ error: "Ce cours n'est pas ouvert à l'inscription" }, 404);
    await env.DB.prepare(
      "INSERT OR IGNORE INTO course_enrollments (course_id, member_id, enrolled_by) VALUES (?, ?, ?)",
    )
      .bind(id, member.id, member.id)
      .run();
    return json({ success: true }, 201);
  }),

  route("GET", "/api/member/courses/:id", async (request, env, params) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return unauthenticated();
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const course = await env.DB.prepare(
      `SELECT c.id, c.title, c.description FROM courses c
       JOIN course_enrollments e ON e.course_id = c.id AND e.member_id = ?
       WHERE c.id = ? AND c.published = 1`,
    )
      .bind(member.id, id)
      .first();
    if (!course) return json({ error: "Cours introuvable" }, 404);
    const lessons = await env.DB.prepare(
      `SELECT l.id, l.title, l.video_url, l.content, l.quiz, l.pass_score,
              p.attempts, p.best_score, p.completed_at
       FROM course_lessons l
       LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.member_id = ?
       WHERE l.course_id = ? ORDER BY l.position, l.id`,
    )
      .bind(member.id, id)
      .all();
    await env.DB.prepare(
      "UPDATE course_enrollments SET last_seen_at = datetime('now') WHERE course_id = ? AND member_id = ?",
    )
      .bind(id, member.id)
      .run();
    return json({
      ...course,
      learner: `${member.first_name} ${member.last_name ?? ""}`.trim(), // nom de l'attestation
      lessons: lessons.results.map((l) => ({
        ...l,
        attempts: l.attempts || 0,
        quiz: parseQuiz(l.quiz).map(({ question, choices }) => ({ question, choices })),
      })),
    });
  }),

  route("POST", "/api/member/lessons/:id/complete", async (request, env, params) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return unauthenticated();
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const lesson = await accessibleLesson(env, id, member.id);
    if (!lesson) return json({ error: "Leçon introuvable" }, 404);
    if (parseQuiz(lesson.quiz).length) return badRequest("Cette leçon se valide en réussissant le quiz");
    await env.DB.prepare(
      `INSERT INTO lesson_progress (lesson_id, member_id, completed_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(lesson_id, member_id) DO UPDATE SET
         completed_at = COALESCE(completed_at, excluded.completed_at), updated_at = datetime('now')`,
    )
      .bind(id, member.id)
      .run();
    return json({ completed: true });
  }),

  route("POST", "/api/member/lessons/:id/quiz", async (request, env, params) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return unauthenticated();
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    const lesson = await accessibleLesson(env, id, member.id);
    if (!lesson) return json({ error: "Leçon introuvable" }, 404);
    const quiz = parseQuiz(lesson.quiz);
    if (!quiz.length) return badRequest("Cette leçon n'a pas de quiz");
    const answers = body?.answers;
    if (!Array.isArray(answers) || answers.length !== quiz.length || !answers.every(Number.isInteger))
      return badRequest("Réponds à toutes les questions");

    const { results, correct, score } = gradeQuiz(quiz, answers);
    const passed = score >= lesson.pass_score;
    // Un échec après une réussite n'annule ni la validation ni le meilleur score.
    await env.DB.prepare(
      `INSERT INTO lesson_progress (lesson_id, member_id, attempts, best_score, completed_at)
       VALUES (?, ?, 1, ?, CASE WHEN ? THEN datetime('now') END)
       ON CONFLICT(lesson_id, member_id) DO UPDATE SET
         attempts = attempts + 1,
         best_score = MAX(COALESCE(best_score, 0), excluded.best_score),
         completed_at = COALESCE(completed_at, excluded.completed_at),
         updated_at = datetime('now')`,
    )
      .bind(id, member.id, score, passed ? 1 : 0)
      .run();
    return json({
      score,
      correct,
      total: quiz.length,
      passed,
      pass_score: lesson.pass_score,
      results: results.map((ok, i) =>
        passed ? { ok, answer: quiz[i].answer, explanation: quiz[i].explanation } : { ok },
      ),
    });
  }),

  // ---------- Questions ----------
  // Un membre ne lit et n'écrit que dans son propre fil.
  route("GET", "/api/member/lessons/:id/messages", async (request, env, params) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return unauthenticated();
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    if (!(await accessibleLesson(env, id, member.id))) return json({ error: "Leçon introuvable" }, 404);
    const rows = await env.DB.prepare(
      `SELECT lm.id, lm.body, lm.created_at, (lm.author_id IS lm.member_id) AS mine, a.first_name AS author
       FROM lesson_messages lm LEFT JOIN members a ON a.id = lm.author_id
       WHERE lm.lesson_id = ? AND lm.member_id = ? ORDER BY lm.id`,
    )
      .bind(id, member.id)
      .all();
    await env.DB.prepare(
      `UPDATE lesson_messages SET read_at = datetime('now')
       WHERE lesson_id = ? AND member_id = ? AND read_at IS NULL AND author_id IS NOT member_id`,
    )
      .bind(id, member.id)
      .run();
    return json({ data: rows.results.map((r) => ({ ...r, mine: !!r.mine })) });
  }),

  route("POST", "/api/member/lessons/:id/messages", async (request, env, params) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return unauthenticated();
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const text = messageText(await getBody(request));
    if (!text) return badRequest(MESSAGE_ERROR);
    if (!(await accessibleLesson(env, id, member.id))) return json({ error: "Leçon introuvable" }, 404);
    await env.DB.prepare("INSERT INTO lesson_messages (lesson_id, member_id, author_id, body) VALUES (?, ?, ?, ?)")
      .bind(id, member.id, member.id, text)
      .run();
    return json({ success: true }, 201);
  }),

  // Réponses pas encore lues, une ligne par leçon.
  route("GET", "/api/member/course-replies", async (request, env) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return unauthenticated();
    const rows = await env.DB.prepare(
      `SELECT l.id AS lesson_id, l.title AS lesson_title, l.course_id
       FROM lesson_messages lm
       JOIN course_lessons l ON l.id = lm.lesson_id
       JOIN courses c ON c.id = l.course_id AND c.published = 1
       JOIN course_enrollments e ON e.course_id = c.id AND e.member_id = lm.member_id
       WHERE lm.member_id = ? AND lm.read_at IS NULL AND lm.author_id IS NOT lm.member_id
       GROUP BY l.id ORDER BY MAX(lm.id) DESC`,
    )
      .bind(member.id)
      .all();
    return json({ data: rows.results });
  }),
];
