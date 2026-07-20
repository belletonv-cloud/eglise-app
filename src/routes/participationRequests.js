import { route } from "../routes.js";
import { json, getBody, badRequest, requireId } from "../lib.js";
import { hasPermission, getMemberFromRequest } from "../auth.js";
import { validate, validationError } from "../validate.js";

// ========================================
// DEMANDES DE PARTICIPATION (côté admin)
// kind = 'admin_request' : l'admin demande, le membre répond (via /api/member/*).
// kind = 'candidacy'     : le membre postule, l'admin répond ici.
// ========================================

export const participationRequestsRoutes = [
  // Nouvelle demande admin → membre. Guard manage_members (POST couvert).
  route("POST", "/api/participation-requests", async (request, env) => {
    const admin = await getMemberFromRequest(request, env);
    if (!admin) return json({ error: "Not authenticated" }, 401);
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate(
      {
        member_id: { required: true, type: "integer" },
        message: { required: true, type: "string", maxLength: 1000 },
        position_label: { type: "string", maxLength: 200 },
        event_id: { type: "integer" },
        event_date: { type: "string", maxLength: 30 },
      },
      body,
    );
    if (errs) return validationError(errs);
    const target = await env.DB.prepare("SELECT id FROM members WHERE id = ?")
      .bind(body.member_id)
      .first();
    if (!target) return json({ error: "Membre introuvable" }, 404);
    const res = await env.DB.prepare(
      `INSERT INTO participation_requests (kind, member_id, created_by, message, position_label, event_id, event_date)
       VALUES ('admin_request', ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        body.member_id,
        admin.id,
        body.message,
        body.position_label || null,
        body.event_id || null,
        body.event_date || null,
      )
      .run();
    const created = await env.DB.prepare(
      "SELECT * FROM participation_requests WHERE id = ?",
    )
      .bind(res.meta.last_row_id)
      .first();
    return json(created, 201);
  }),

  // Liste admin (filtres kind/status). hasPermission en handler : GET hors guard.
  route("GET", "/api/participation-requests", async (request, env, params, url) => {
    if (!(await hasPermission(request, env, "manage_members")))
      return json({ error: "Forbidden" }, 403);
    const kind = url.searchParams.get("kind");
    const status = url.searchParams.get("status");
    const conditions = [];
    const values = [];
    if (kind) {
      conditions.push("pr.kind = ?");
      values.push(kind);
    }
    if (status) {
      conditions.push("pr.status = ?");
      values.push(status);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = await env.DB.prepare(
      `SELECT pr.*, m.first_name, m.last_name, m.email,
              c.first_name AS created_by_first, c.last_name AS created_by_last
       FROM participation_requests pr
       JOIN members m ON m.id = pr.member_id
       LEFT JOIN members c ON c.id = pr.created_by
       ${where}
       ORDER BY pr.created_at DESC`,
    )
      .bind(...values)
      .all();
    return json({ data: rows.results });
  }),

  // Décision admin : accepter/refuser une candidature, ou annuler une demande.
  route("PUT", "/api/participation-requests/:id", async (request, env, params) => {
    const admin = await getMemberFromRequest(request, env);
    if (!admin) return json({ error: "Not authenticated" }, 401);
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate(
      {
        status: { required: true, type: "string", enum: ["accepted", "declined", "cancelled"] },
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
    if (req.status !== "pending")
      return badRequest("Cette demande a déjà été traitée");
    // L'admin décide des candidatures ; il ne peut qu'annuler ses propres demandes
    // (la réponse accepter/refuser d'une admin_request appartient au membre).
    if (req.kind === "admin_request" && body.status !== "cancelled")
      return badRequest("Seul le membre peut accepter ou refuser une demande reçue");
    if (req.kind === "candidacy" && body.status === "cancelled")
      return badRequest("Une candidature s'accepte ou se refuse");
    await env.DB.prepare(
      `UPDATE participation_requests
       SET status = ?, response_note = ?, responded_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(body.status, body.response_note || null, id)
      .run();
    const updated = await env.DB.prepare(
      "SELECT * FROM participation_requests WHERE id = ?",
    )
      .bind(id)
      .first();
    return json(updated);
  }),
];
