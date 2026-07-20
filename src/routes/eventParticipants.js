import { route } from "../routes.js";
import { json, getBody, badRequest, requireId } from "../lib.js";
import { validate, validationError } from "../validate.js";

// ========================================
// PARTICIPANTS AUX ÉVÉNEMENTS (church_events)
// POST/DELETE couverts par le guard existant /api/church-events (edit_members).
// GET ouverts, cohérents avec les autres GET church-events (données non sensibles).
// ========================================

export const eventParticipantsRoutes = [
  // Participants d'un événement + résumé confirmés/total.
  route("GET", "/api/church-events/:id/participants", async (request, env, params, url) => {
    const eventId = requireId(params);
    if (!eventId) return badRequest("ID invalide");
    const occurrence = url.searchParams.get("occurrence_date") || null;
    const rows = await env.DB.prepare(
      `SELECT cep.id, cep.member_id, cep.occurrence_date, cep.attendance_status, cep.responded_at,
              m.first_name, m.last_name
       FROM church_event_participants cep
       JOIN members m ON m.id = cep.member_id
       WHERE cep.event_id = ? AND (? IS NULL OR COALESCE(cep.occurrence_date, '') = COALESCE(?, ''))
       ORDER BY m.last_name, m.first_name`,
    )
      .bind(eventId, occurrence, occurrence)
      .all();
    const participants = rows.results;
    const confirmed = participants.filter((p) => p.attendance_status === "present").length;
    return json({ data: participants, summary: { confirmed, total: participants.length } });
  }),

  // Ajout de participants (admin). INSERT OR IGNORE via l'index unique.
  route("POST", "/api/church-events/:id/participants", async (request, env, params) => {
    const eventId = requireId(params);
    if (!eventId) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate(
      {
        member_ids: { required: true, type: "array" },
        occurrence_date: { type: "string", maxLength: 30 },
      },
      body,
    );
    if (errs) return validationError(errs);
    const ids = body.member_ids.filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) return badRequest("member_ids invalide");
    let added = 0;
    for (const mid of ids) {
      const res = await env.DB.prepare(
        "INSERT OR IGNORE INTO church_event_participants (event_id, member_id, occurrence_date) VALUES (?, ?, ?)",
      )
        .bind(eventId, mid, body.occurrence_date || null)
        .run();
      if (res.meta.changes) added++;
    }
    return json({ success: true, added }, 201);
  }),

  // Retrait d'un participant (admin), par id de ligne de participation.
  route("DELETE", "/api/church-events/:id/participants/:pid", async (request, env, params) => {
    const eventId = requireId({ id: params.id });
    const pid = parseInt(params.pid || "0", 10);
    if (!eventId || !pid || pid <= 0) return badRequest("ID invalide");
    const res = await env.DB.prepare(
      "DELETE FROM church_event_participants WHERE id = ? AND event_id = ?",
    )
      .bind(pid, eventId)
      .run();
    if (!res.meta.changes) return json({ error: "Participant introuvable" }, 404);
    return json({ success: true });
  }),

  // Résumé par événement pour les badges "X/Y confirmés" de la vue admin.
  // Chemin distinct : /api/church-events/participants-summary serait capturé
  // par GET /api/church-events/:id enregistré avant ce module.
  route("GET", "/api/church-event-participants/summary", async (request, env, params, url) => {
    const rows = await env.DB.prepare(
      `SELECT event_id, occurrence_date,
              COUNT(*) AS total,
              SUM(CASE WHEN attendance_status = 'present' THEN 1 ELSE 0 END) AS confirmed,
              SUM(CASE WHEN attendance_status = 'absent' THEN 1 ELSE 0 END) AS absent,
              SUM(CASE WHEN attendance_status = 'maybe' THEN 1 ELSE 0 END) AS maybe
       FROM church_event_participants
       GROUP BY event_id, occurrence_date`,
    ).all();
    return json({ data: rows.results });
  }),
];
