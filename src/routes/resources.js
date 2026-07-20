import { route } from "../routes.js";
import { json, getBody, badRequest, requireId } from "../lib.js";
import { hasPermission, getMemberFromRequest } from "../auth.js";
import { validate, validationError } from "../validate.js";

// ========================================
// RESSOURCES PARTAGÉES (espace membre)
// Pattern messages/message_recipients : destinataires matérialisés à la création.
// ========================================

// Résout la liste des member_ids destinataires selon le ciblage.
// Exportée pour les tests.
export async function resolveRecipients(env, body) {
  const targetType = body.target_type || "members";
  if (targetType === "team") {
    if (!body.team_id) return { error: "team_id est requis pour le ciblage équipe" };
    const rows = await env.DB.prepare(
      "SELECT member_id FROM team_members WHERE team_id = ?",
    )
      .bind(body.team_id)
      .all();
    return { ids: rows.results.map((r) => r.member_id), targetId: body.team_id };
  }
  if (targetType === "house_group") {
    if (!body.house_group_id) return { error: "house_group_id est requis pour le ciblage groupe" };
    const rows = await env.DB.prepare(
      "SELECT member_id FROM group_members WHERE group_id = ?",
    )
      .bind(body.house_group_id)
      .all();
    return { ids: rows.results.map((r) => r.member_id), targetId: body.house_group_id };
  }
  if (targetType === "all") {
    // Filtre membership_type : getMemberFromRequest auto-crée un membre pour tout
    // compte Google entrant — ne jamais cibler "tous" sans ce filtre.
    const rows = await env.DB.prepare(
      "SELECT id FROM members WHERE membership_type IN ('member', 'staff') AND email IS NOT NULL AND email != ''",
    ).all();
    return { ids: rows.results.map((r) => r.id), targetId: null };
  }
  // 'members' : liste explicite
  const ids = Array.isArray(body.member_ids) ? body.member_ids.filter((n) => Number.isInteger(n) && n > 0) : [];
  if (!ids.length) return { error: "member_ids est requis pour le ciblage membres" };
  return { ids, targetId: null };
}

export const resourcesRoutes = [
  // Création + fan-out destinataires. Guard manage_resources (POST couvert par RBAC_GUARDS).
  route("POST", "/api/resources", async (request, env) => {
    const member = await getMemberFromRequest(request, env);
    if (!member) return json({ error: "Not authenticated" }, 401);
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate(
      {
        title: { required: true, type: "string", maxLength: 200 },
        description: { type: "string", maxLength: 2000 },
        url: { required: true, type: "string", maxLength: 2000 },
        target_type: { type: "string", enum: ["members", "team", "house_group", "all"] },
        expires_at: { type: "string", maxLength: 30 },
      },
      body,
    );
    if (errs) return validationError(errs);

    const resolved = await resolveRecipients(env, body);
    if (resolved.error) return badRequest(resolved.error);
    if (!resolved.ids.length) return badRequest("Aucun destinataire trouvé pour ce ciblage");

    const res = await env.DB.prepare(
      "INSERT INTO resources (title, description, url, target_type, target_id, expires_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(
        body.title,
        body.description || null,
        body.url,
        body.target_type || "members",
        resolved.targetId,
        body.expires_at || null,
        member.id,
      )
      .run();
    const resourceId = res.meta.last_row_id;
    for (const mid of resolved.ids) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO resource_recipients (resource_id, member_id) VALUES (?, ?)",
      )
        .bind(resourceId, mid)
        .run();
    }
    const created = await env.DB.prepare("SELECT * FROM resources WHERE id = ?")
      .bind(resourceId)
      .first();
    return json({ ...created, recipient_count: resolved.ids.length }, 201);
  }),

  // Liste admin avec stats de consultation.
  // hasPermission en handler : les GET échappent au guard central et ces données
  // exposent les consultations des membres (CORS = *).
  route("GET", "/api/resources", async (request, env) => {
    if (!(await hasPermission(request, env, "manage_resources")))
      return json({ error: "Forbidden" }, 403);
    const rows = await env.DB.prepare(
      `SELECT r.*,
        m.first_name AS creator_first, m.last_name AS creator_last,
        (SELECT COUNT(*) FROM resource_recipients rr WHERE rr.resource_id = r.id) AS recipient_count,
        (SELECT COUNT(*) FROM resource_recipients rr WHERE rr.resource_id = r.id AND rr.first_accessed_at IS NOT NULL) AS consulted_count
       FROM resources r
       LEFT JOIN members m ON m.id = r.created_by
       ORDER BY r.created_at DESC`,
    ).all();
    return json({ data: rows.results });
  }),

  // Détail admin : lignes par membre (qui a consulté, quand, combien de fois).
  route("GET", "/api/resources/:id", async (request, env, params) => {
    if (!(await hasPermission(request, env, "manage_resources")))
      return json({ error: "Forbidden" }, 403);
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const resource = await env.DB.prepare("SELECT * FROM resources WHERE id = ?")
      .bind(id)
      .first();
    if (!resource) return json({ error: "Ressource introuvable" }, 404);
    const recipients = (
      await env.DB.prepare(
        `SELECT rr.member_id, rr.first_accessed_at, rr.last_accessed_at, rr.access_count,
                m.first_name, m.last_name, m.email
         FROM resource_recipients rr
         JOIN members m ON m.id = rr.member_id
         WHERE rr.resource_id = ?
         ORDER BY m.last_name, m.first_name`,
      )
        .bind(id)
        .all()
    ).results;
    return json({ ...resource, recipients });
  }),

  route("PUT", "/api/resources/:id", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    const body = await getBody(request);
    if (!body) return badRequest("Corps JSON invalide");
    const errs = validate(
      {
        title: { type: "string", maxLength: 200 },
        description: { type: "string", maxLength: 2000 },
        url: { type: "string", maxLength: 2000 },
        expires_at: { type: "string", maxLength: 30 },
      },
      body,
    );
    if (errs) return validationError(errs);
    const updates = [];
    const values = [];
    for (const field of ["title", "description", "url", "expires_at"]) {
      if (field in body) {
        updates.push(`${field} = ?`);
        values.push(body[field] === "" ? null : body[field]);
      }
    }
    if (!updates.length) return badRequest("Aucun champ à mettre à jour");
    updates.push("updated_at = datetime('now')");
    values.push(id);
    const res = await env.DB.prepare(
      `UPDATE resources SET ${updates.join(", ")} WHERE id = ?`,
    )
      .bind(...values)
      .run();
    if (!res.meta.changes) return json({ error: "Ressource introuvable" }, 404);
    const updated = await env.DB.prepare("SELECT * FROM resources WHERE id = ?")
      .bind(id)
      .first();
    return json(updated);
  }),

  route("DELETE", "/api/resources/:id", async (request, env, params) => {
    const id = requireId(params);
    if (!id) return badRequest("ID invalide");
    // Suppression explicite des destinataires (indépendant du pragma foreign_keys)
    await env.DB.prepare("DELETE FROM resource_recipients WHERE resource_id = ?")
      .bind(id)
      .run();
    const res = await env.DB.prepare("DELETE FROM resources WHERE id = ?")
      .bind(id)
      .run();
    if (!res.meta.changes) return json({ error: "Ressource introuvable" }, 404);
    return json({ success: true });
  }),
];
