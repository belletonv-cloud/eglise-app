import { json, badRequest, getBody } from "../lib.js";
import { getMemberFromRequest } from "../auth.js";
import { route } from "../routes.js";

const AUDIENCES = ["all", "leaders", "admins"];
const PATH = /^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/;

// Ce réglage ne décide que de l'affichage des pages. Les droits sur les données
// restent ceux des rôles, vérifiés par chaque route.
export const pageVisibilityRoutes = [
  route("GET", "/api/page-visibility", async (request, env) => {
    const rows = await env.DB.prepare("SELECT path, audience FROM page_visibility").all();
    return json({ data: Object.fromEntries(rows.results.map((r) => [r.path, r.audience])) });
  }),

  // Remplace tout le réglage. Une page en « all » est simplement retirée.
  route("PUT", "/api/page-visibility", async (request, env) => {
    const member = await getMemberFromRequest(request, env);
    if (member?.role !== "admin") return json({ error: "Réservé aux administrateurs" }, 403);
    const pages = (await getBody(request))?.pages;
    if (!pages || typeof pages !== "object" || Array.isArray(pages)) return badRequest("Liste des pages attendue");
    const entries = Object.entries(pages);
    if (entries.length > 100) return badRequest("Trop de pages");
    for (const [path, audience] of entries) {
      if (path.length > 100 || !PATH.test(path) || path === "/") return badRequest(`Page invalide : ${path.slice(0, 100)}`);
      if (!AUDIENCES.includes(audience)) return badRequest(`Choix invalide pour ${path}`);
    }
    const restricted = entries.filter(([, audience]) => audience !== "all");
    await env.DB.batch([
      env.DB.prepare("DELETE FROM page_visibility"),
      ...restricted.map(([path, audience]) =>
        env.DB.prepare("INSERT INTO page_visibility (path, audience, updated_by) VALUES (?, ?, ?)").bind(path, audience, member.id),
      ),
    ]);
    return json({ success: true, data: Object.fromEntries(restricted) });
  }),
];
