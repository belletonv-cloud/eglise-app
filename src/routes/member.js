import { route } from "../routes.js";
import { json, getBody, badRequest, requireId } from "../lib.js";
import { getMemberFromRequest } from "../auth.js";
import { validate, validationError } from "../validate.js";

// ========================================
// SURFACE MEMBRE CONNECTÉ (/api/member/*)
// Volontairement hors RBAC_GUARDS : chaque handler authentifie via
// getMemberFromRequest (token Firebase du site public ou de l'app admin).
// ========================================

async function requireMember(request, env) {
  const member = await getMemberFromRequest(request, env);
  if (!member) return { response: json({ error: "Not authenticated" }, 401) };
  return { member };
}

export const memberRoutes = [
  // Profil + compteurs pour le dashboard de l'espace membre.
  route("GET", "/api/member/me", async (request, env) => {
    const { member, response } = await requireMember(request, env);
    if (response) return response;
    const teams = (
      await env.DB.prepare(
        `SELECT t.id, t.name, tm.position FROM team_members tm
         JOIN teams t ON t.id = tm.team_id WHERE tm.member_id = ?`,
      )
        .bind(member.id)
        .all()
    ).results;
    const houseGroups = (
      await env.DB.prepare(
        `SELECT hg.id, hg.name FROM group_members gm
         JOIN house_groups hg ON hg.id = gm.group_id WHERE gm.member_id = ?`,
      )
        .bind(member.id)
        .all()
    ).results;
    const pendingRequests = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM participation_requests WHERE member_id = ? AND kind = 'admin_request' AND status = 'pending'",
    )
      .bind(member.id)
      .first();
    const unreadResources = await env.DB.prepare(
      `SELECT COUNT(*) AS count FROM resource_recipients rr
       JOIN resources r ON r.id = rr.resource_id
       WHERE rr.member_id = ? AND rr.first_accessed_at IS NULL
         AND (r.expires_at IS NULL OR r.expires_at >= date('now'))`,
    )
      .bind(member.id)
      .first();
    return json({
      member: {
        id: member.id,
        first_name: member.first_name,
        last_name: member.last_name,
        email: member.email,
        role: member.role,
      },
      teams,
      house_groups: houseGroups,
      pending_requests: pendingRequests?.count || 0,
      unread_resources: unreadResources?.count || 0,
    });
  }),

  // Mes ressources non expirées.
  route("GET", "/api/member/resources", async (request, env) => {
    const { member, response } = await requireMember(request, env);
    if (response) return response;
    const rows = await env.DB.prepare(
      `SELECT r.id, r.title, r.description, r.url, r.created_at, r.expires_at,
              rr.first_accessed_at, rr.last_accessed_at, rr.access_count,
              m.first_name AS shared_by_first, m.last_name AS shared_by_last
       FROM resource_recipients rr
       JOIN resources r ON r.id = rr.resource_id
       LEFT JOIN members m ON m.id = r.created_by
       WHERE rr.member_id = ? AND (r.expires_at IS NULL OR r.expires_at >= date('now'))
       ORDER BY r.created_at DESC`,
    )
      .bind(member.id)
      .all();
    return json({ data: rows.results });
  }),

  // Tracking automatique de consultation : première/dernière consultation + compteur.
  // Retourne l'URL pour que le client l'ouvre APRÈS le log.
  route("POST", "/api/member/resources/:id/access", async (request, env, params) => {
    const { member, response } = await requireMember(request, env);
    if (response) return response;
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const row = await env.DB.prepare(
      `SELECT r.url, r.expires_at FROM resource_recipients rr
       JOIN resources r ON r.id = rr.resource_id
       WHERE rr.resource_id = ? AND rr.member_id = ?`,
    )
      .bind(id, member.id)
      .first();
    if (!row) return json({ error: "Ressource non partagée avec vous" }, 403);
    if (row.expires_at && row.expires_at < new Date().toISOString().slice(0, 10))
      return json({ error: "Ressource expirée" }, 410);
    await env.DB.prepare(
      `UPDATE resource_recipients
       SET first_accessed_at = COALESCE(first_accessed_at, datetime('now')),
           last_accessed_at = datetime('now'),
           access_count = access_count + 1
       WHERE resource_id = ? AND member_id = ?`,
    )
      .bind(id, member.id)
      .run();
    return json({ success: true, url: row.url });
  }),

  // Mes demandes (les deux kinds : demandes reçues + mes candidatures).
  route("GET", "/api/member/requests", async (request, env) => {
    const { member, response } = await requireMember(request, env);
    if (response) return response;
    const rows = await env.DB.prepare(
      `SELECT pr.*, m.first_name AS created_by_first, m.last_name AS created_by_last
       FROM participation_requests pr
       LEFT JOIN members m ON m.id = pr.created_by
       WHERE pr.member_id = ?
       ORDER BY pr.created_at DESC`,
    )
      .bind(member.id)
      .all();
    return json({ data: rows.results });
  }),

  // Répondre à une demande admin_request qui m'est adressée.
  route("POST", "/api/member/requests/:id/respond", async (request, env, params) => {
    const { member, response } = await requireMember(request, env);
    if (response) return response;
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate(
      {
        status: { required: true, type: "string", enum: ["accepted", "declined"] },
        response_note: { type: "string", maxLength: 1000 },
      },
      body,
    );
    if (errs) return validationError(errs);
    const req = await env.DB.prepare(
      "SELECT * FROM participation_requests WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!req) return json({ error: "Demande introuvable" }, 404);
    if (req.member_id !== member.id) return json({ error: "Forbidden" }, 403);
    if (req.kind !== "admin_request")
      return badRequest("Seules les demandes reçues peuvent être répondues ici");
    if (req.status !== "pending")
      return badRequest("Cette demande a déjà été traitée");
    await env.DB.prepare(
      `UPDATE participation_requests
       SET status = ?, response_note = ?, responded_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(body.status, body.response_note || null, id)
      .run();
    // Acceptation d'une demande liée à un événement → participation confirmée.
    if (body.status === "accepted" && req.event_id) {
      const existing = await env.DB.prepare(
        "SELECT id FROM church_event_participants WHERE event_id = ? AND member_id = ? AND COALESCE(occurrence_date, '') = COALESCE(?, '')",
      )
        .bind(req.event_id, member.id, req.event_date || null)
        .first();
      if (existing) {
        await env.DB.prepare(
          "UPDATE church_event_participants SET attendance_status = 'present', responded_at = datetime('now') WHERE id = ?",
        )
          .bind(existing.id)
          .run();
      } else {
        await env.DB.prepare(
          "INSERT INTO church_event_participants (event_id, member_id, occurrence_date, attendance_status, added_by, responded_at) VALUES (?, ?, ?, 'present', ?, datetime('now'))",
        )
          .bind(req.event_id, member.id, req.event_date || null, req.created_by)
          .run();
      }
    }
    const updated = await env.DB.prepare(
      "SELECT * FROM participation_requests WHERE id = ?",
    )
      .bind(id)
      .first();
    return json(updated);
  }),

  // Candidature à un poste (bloc Louange du site public).
  route("POST", "/api/member/candidacies", async (request, env) => {
    const { member, response } = await requireMember(request, env);
    if (response) return response;
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate(
      {
        position_key: { required: true, type: "string", maxLength: 100 },
        position_label: { required: true, type: "string", maxLength: 200 },
        message: { type: "string", maxLength: 1000 },
      },
      body,
    );
    if (errs) return validationError(errs);
    const existing = await env.DB.prepare(
      "SELECT id FROM participation_requests WHERE member_id = ? AND kind = 'candidacy' AND position_key = ? AND status = 'pending'",
    )
      .bind(member.id, body.position_key)
      .first();
    if (existing)
      return badRequest("Vous avez déjà une candidature en attente pour ce poste");
    const res = await env.DB.prepare(
      `INSERT INTO participation_requests (kind, member_id, created_by, message, position_key, position_label)
       VALUES ('candidacy', ?, ?, ?, ?, ?)`,
    )
      .bind(member.id, member.id, body.message || null, body.position_key, body.position_label)
      .run();
    const created = await env.DB.prepare(
      "SELECT * FROM participation_requests WHERE id = ?",
    )
      .bind(res.meta.last_row_id)
      .first();
    return json(created, 201);
  }),

  // Mes événements (participations futures, jointes à church_events).
  route("GET", "/api/member/events", async (request, env) => {
    const { member, response } = await requireMember(request, env);
    if (response) return response;
    const rows = await env.DB.prepare(
      `SELECT cep.id AS participation_id, cep.event_id, cep.occurrence_date,
              cep.attendance_status, cep.responded_at,
              ce.title, ce.start_date, ce.start_time, ce.location, ce.repeat_period
       FROM church_event_participants cep
       LEFT JOIN church_events ce ON ce.id = cep.event_id
       WHERE cep.member_id = ?
         AND (
           COALESCE(cep.occurrence_date, ce.start_date) IS NULL
           OR COALESCE(cep.occurrence_date, ce.start_date) >= date('now', '-1 day')
           OR (ce.repeat_period IS NOT NULL AND ce.repeat_period != '')
         )
       ORDER BY COALESCE(cep.occurrence_date, ce.start_date)`,
    )
      .bind(member.id)
      .all();
    return json({ data: rows.results });
  }),

  // Indiquer ma présence (present/absent/maybe) sur un événement.
  // SELECT-puis-UPDATE/INSERT : ON CONFLICT ne cible pas proprement l'index
  // unique sur expression COALESCE(occurrence_date, '').
  route("POST", "/api/member/events/:id/attendance", async (request, env, params) => {
    const { member, response } = await requireMember(request, env);
    if (response) return response;
    const eventId = requireId(params);
    if (!eventId) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate(
      {
        status: { required: true, type: "string", enum: ["present", "absent", "maybe"] },
        occurrence_date: { type: "string", maxLength: 30 },
      },
      body,
    );
    if (errs) return validationError(errs);
    const occurrence = body.occurrence_date || null;
    const existing = await env.DB.prepare(
      "SELECT id FROM church_event_participants WHERE event_id = ? AND member_id = ? AND COALESCE(occurrence_date, '') = COALESCE(?, '')",
    )
      .bind(eventId, member.id, occurrence)
      .first();
    if (existing) {
      await env.DB.prepare(
        "UPDATE church_event_participants SET attendance_status = ?, responded_at = datetime('now') WHERE id = ?",
      )
        .bind(body.status, existing.id)
        .run();
    } else {
      await env.DB.prepare(
        "INSERT INTO church_event_participants (event_id, member_id, occurrence_date, attendance_status, responded_at) VALUES (?, ?, ?, ?, datetime('now'))",
      )
        .bind(eventId, member.id, occurrence, body.status)
        .run();
    }
    return json({ success: true, status: body.status });
  }),
];
