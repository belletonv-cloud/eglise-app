import { json } from "../lib.js";
import { getMemberFromRequest } from "../auth.js";
import { route } from "../routes.js";
import { listBackups, readBackup, runBackup } from "../backup.js";

// Les sauvegardes contiennent toutes les données personnelles : administrateurs seulement.
async function isAdmin(request, env) {
  return (await getMemberFromRequest(request, env))?.role === "admin";
}
const forbidden = () => json({ error: "Réservé aux administrateurs" }, 403);
const notConfigured = () => json({ error: "Sauvegarde non configurée (espace KV BACKUPS absent)" }, 503);

export const backupsRoutes = [
  route("GET", "/api/admin/backups", async (request, env) => {
    if (!(await isAdmin(request, env))) return forbidden();
    if (!env.BACKUPS) return notConfigured();
    return json({ data: await listBackups(env.BACKUPS) });
  }),

  route("POST", "/api/admin/backups", async (request, env) => {
    if (!(await isAdmin(request, env))) return forbidden();
    if (!env.BACKUPS) return notConfigured();
    return json(await runBackup(env), 201);
  }),

  route("GET", "/api/admin/backups/:date", async (request, env, params) => {
    if (!(await isAdmin(request, env))) return forbidden();
    if (!env.BACKUPS) return notConfigured();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.date)) return json({ error: "Date invalide" }, 400);
    const backup = await readBackup(env.BACKUPS, params.date);
    if (!backup) return json({ error: "Sauvegarde introuvable" }, 404);
    const res = json(backup);
    res.headers.set("Content-Disposition", `attachment; filename="eglise-sauvegarde-${params.date}.json"`);
    return res;
  }),
];
