// Église App — Cloudflare Worker (API)
import { CORS, json } from "./lib.js";
import { requirePermission, getMemberFromRequest, hasUnverifiedEmail } from "./auth.js";
import { rateLimit } from "./rate-limit.js";
import { processWebhookRetries } from "./webhooks.js";
import { selectUndigestedAccesses, formatDigestHtml, markDigested } from "./digest.js";
import { sendFcmV1 } from "./fcm.js";
import { logApiCall } from "./logger.js";
import { runBackup } from "./backup.js";
import { routes0, routes2, routes3 } from "./routes/index.js";

function createRouter(routes) {
  return function (request, env) {
    const url = new URL(request.url);
    const method = request.method;
    for (const rt of routes) {
      const match = rt.pattern.exec(url.pathname);
      if (rt.method === method && match) {
        const params = {};
        if (rt.names) {
          for (let i = 0; i < rt.names.length; i++) {
            params[rt.names[i]] = match[i + 1];
          }
        }
        return rt.handler(request, env, params, url);
      }
    }
    return new Response("Not Found", { status: 404, headers: CORS });
  };
}

const allRoutes = [...routes0, ...routes2, ...routes3];
const router2 = createRouter(allRoutes);

const RBAC_GUARDS = [
  { prefix: "/api/members", perm: "edit_members" },
  { prefix: "/api/teams", perm: "edit_teams" },
  { prefix: "/api/arrangements", perm: "edit_music" },
  { prefix: "/api/songs", perm: "edit_music" },
  { prefix: "/api/plans", perm: "schedule" },
  { prefix: "/api/plan-items", perm: "schedule" },
  { prefix: "/api/house-groups", perm: "edit_members" },
  { prefix: "/api/email-templates", perm: "manage_members" },
  { prefix: "/api/plan-templates", perm: "schedule" },
  { prefix: "/api/announcements", perm: "edit_members" },
  { prefix: "/api/polls", perm: "edit_members" },
  { prefix: "/api/church-events", perm: "edit_members" },
  { prefix: "/api/attendances", perm: "edit_members" },
  { prefix: "/api/plan-template-items", perm: "schedule" },
  { prefix: "/api/send-bulk-email", perm: "manage_members" },
  { prefix: "/api/send-email", perm: "manage_members" },
  { prefix: "/api/email-logs", perm: "manage_members" },
  { prefix: "/api/attachments", perm: "edit_members" },
  { prefix: "/api/checklist-templates", perm: "schedule" },
  { prefix: "/api/checklist-template-items", perm: "schedule" },
  { prefix: "/api/plan-checklists", perm: "schedule" },
  { prefix: "/api/messages", perm: "edit_members" },
  { prefix: "/api/member-exceptions", perm: "manage_members" },
  { prefix: "/api/communication-preferences", perm: "edit_members" },
  { prefix: "/api/resources", perm: "manage_resources" },
  { prefix: "/api/courses", perm: "manage_courses" },
  { prefix: "/api/course-lessons", perm: "manage_courses" },
  { prefix: "/api/participation-requests", perm: "manage_members" },
];

function checkRbacGuard(path, method) {
  if (method === "GET" || method === "OPTIONS") return null;
  // /api/member/* (surface membre connecté) est volontairement hors guards :
  // chaque handler fait sa propre auth via getMemberFromRequest.
  const memberPaths = [
    /^\/api\/arrangements\/\d+\/drawings(\/|$)/,
    /^\/api\/arrangements\/\d+\/annotations(\/|$)/,
    /^\/api\/polls\/\d+\/vote$/,
    /^\/api\/messages\/\d+\/read$/,
  ];
  // Un bénévole répond à sa propre convocation : le handler vérifie que c'est
  // la sienne, et qu'il n'en change que le statut.
  if (method === "PUT" && /^\/api\/plans\/\d+\/scheduled-people\/\d+$/.test(path)) return null;
  for (const re of memberPaths) {
    if (re.test(path)) return null;
  }
  for (const g of RBAC_GUARDS) {
    if (
      path === g.prefix ||
      path.startsWith(g.prefix + "/") ||
      path.startsWith(g.prefix + "?")
    ) {
      return g.perm;
    }
  }
  return null;
}

// Tout /api/* exige un membre connecté, sauf ces routes. Une nouvelle route est
// donc protégée par défaut : n'ajouter ici que ce qui est public par nature ou
// dont le handler vérifie lui-même un jeton/secret.
const PUBLIC_ROUTES = [
  ["GET", /^\/api\/health$/],
  // Agenda du site vitrine (les participants, eux, restent protégés)
  ["GET", /^\/api\/church-events$/],
  ["GET", /^\/api\/church-events\/[^/]+$/],
  ["GET", /^\/api\/church-events\/[^/]+\/exceptions$/],
  // Liens à jeton
  ["GET", /^\/api\/public\/plans\/[^/]+$/],
  ["GET", /^\/api\/invitations\/[^/]+$/],
  ["POST", /^\/api\/invitations\/[^/]+\/redeem$/],
  ["POST", /^\/api\/oneclick$/],
  ["POST", /^\/api\/webhook\/incoming\/[^/]+$/],
  // Appels machine : x-internal-sync vérifié dans le handler
  ["POST", /^\/api\/pco-sync$/],
];

export function isPublicRoute(path, method) {
  return PUBLIC_ROUTES.some(([m, re]) => m === method && re.test(path));
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS });
    }
    // Lecture publique de l'agenda (site vitrine, sans jeton) : servie depuis le
    // cache de bordure 60 s pour ne pas relire D1 à chaque page vue. Le quota
    // quotidien de lectures D1 (offre gratuite) était épuisé par ces appels.
    const url0 = new URL(request.url);
    const cachable =
      request.method === "GET" &&
      url0.pathname === "/api/church-events" &&
      !request.headers.get("Authorization") &&
      typeof caches !== "undefined" &&
      caches.default;
    if (cachable) {
      try {
        const hit = await caches.default.match(new Request(url0.toString()));
        if (hit) return hit;
      } catch {}
    }
    // Les lectures anonymes (GET sans jeton) ne passent pas par la limitation
    // de débit : elle lit et écrit D1 à chaque requête, ce qui épuisait le quota
    // quotidien de lectures. Les écritures et les accès authentifiés restent limités.
    const lectureAnonyme =
      request.method === "GET" && !request.headers.get("Authorization");
    if (!lectureAnonyme && (await rateLimit(request, env))) {
      return new Response("Too Many Requests", { status: 429, headers: CORS });
    }

    const path = new URL(request.url).pathname;
    const isPublic = isPublicRoute(path, request.method);
    if (!isPublic && (await hasUnverifiedEmail(request, env))) {
      return json({ error: "email_not_verified" }, 403);
    }
    const requiredPerm = checkRbacGuard(path, request.method);
    if (requiredPerm) {
      const guard = await requirePermission(request, env, requiredPerm);
      if (guard) return guard;
    }
    if (!isPublic && !(await getMemberFromRequest(request, env))) {
      return json({ error: "Not authenticated" }, 401);
    }

    // Un corps JSON doit être un objet : du texte illisible, un tableau ou null
    // faisaient planter les routes qui lisent body.champ.
    const type = request.headers.get("Content-Type") ?? "";
    if (!isPublic && ["POST", "PUT", "PATCH"].includes(request.method) && (!type || type.includes("application/json"))) {
      const text = await request.clone().text();
      if (text.trim()) {
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch {}
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
          return json({ error: "Le contenu envoyé n'est pas un objet JSON valide" }, 400);
      }
    }

    const startTime = Date.now();
    try {
      const response = await router2(request, env);
      await logApiCall(request, env, response, Date.now() - startTime);
      if (cachable && response.status === 200) {
        const copie = new Response(response.body, response);
        copie.headers.set("Cache-Control", "public, max-age=60");
        try {
          await caches.default.put(new Request(url0.toString()), copie.clone());
        } catch {}
        return copie;
      }
      return response;
    } catch (e) {
      await logApiCall(request, env, null, Date.now() - startTime, e);
      console.error("Unhandled route error:", e);
      // Erreurs dues à la demande, pas au serveur : un élément lié qui n'existe
      // pas, un doublon, un champ obligatoire absent.
      const message = String(e?.message ?? "");
      if (/FOREIGN KEY constraint failed/.test(message))
        return json({ error: "Un élément lié est introuvable" }, 404);
      if (/UNIQUE constraint failed/.test(message))
        return json({ error: "Cet élément existe déjà" }, 409);
      if (/NOT NULL constraint failed|D1_TYPE_ERROR/.test(message))
        return json({ error: "Des informations obligatoires manquent" }, 400);
      return json({ error: "Internal server error" }, 500);
    }
  },

  async scheduled(event, env) {
    // Le dimanche : sauvegarde complète de la base (le cron passe chaque jour à 8 h UTC).
    if (new Date(event.scheduledTime ?? Date.now()).getUTCDay() === 0) {
      try {
        await runBackup(env, new Date(event.scheduledTime ?? Date.now()));
      } catch (e) {
        console.error("Sauvegarde hebdomadaire échouée :", e);
      }
    }
    await processWebhookRetries(env);

    const apiKey = env.RESEND_API_KEY;
    const from = env.EMAIL_FROM || "no-reply@example.com";
    const frontend = env.FRONTEND_URL || "https://eglise-app.pages.dev";

    async function sendReminders(daysBefore, columnFlag) {
      const plans = await env.DB.prepare(
        `SELECT p.id, p.date, p.time, p.theme, st.name as service_type_name
         FROM plans p
         LEFT JOIN service_types st ON st.id = p.service_type_id
         WHERE p.date = date('now', '+${daysBefore} days')
           AND p.status = 'planned'
           AND p.${columnFlag} = 0`,
      ).all();

      for (const plan of plans.results) {
        const participants = await env.DB.prepare(
          `SELECT m.first_name, m.last_name, m.email, sp.status, sp.position, t.name as team_name
           FROM scheduled_people sp
           JOIN members m ON m.id = sp.member_id
           LEFT JOIN teams t ON t.id = sp.team_id
           WHERE sp.plan_id = ?`,
        )
          .bind(plan.id)
          .all();

        for (const p of participants.results) {
          if (!p.email) continue;
          if (p.status === "declined") continue;
          const dayLabel = daysBefore === 2 ? "J-2" : "rappel";
          const html = `<p>Bonjour ${p.first_name},</p>
            <p>Ceci est un ${dayLabel} : tu es planifié(e) pour le service du <strong>${plan.date} à ${plan.time || "10:00"}</strong>.</p>
            ${p.team_name ? `<p>Équipe: ${p.team_name}${p.position ? ` (${p.position})` : ""}</p>` : ""}
            <p>Merci de confirmer ta présence sur <a href="${frontend}/mon-compte">ton compte</a>.</p>
            <p>Merci !</p>`;
          try {
            await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
              },
              body: JSON.stringify({
                from,
                to: p.email,
                subject: `Rappel: Service ${plan.date}`,
                html,
              }),
            });
          } catch (e) {
            console.error("send reminder failed", e);
          }
        }

        await env.DB.prepare(`UPDATE plans SET ${columnFlag} = 1 WHERE id = ?`)
          .bind(plan.id)
          .run();
      }
    }

    await sendReminders(2, "reminder_j2_sent");
    await sendReminders(1, "reminder_j1_sent");

    // Digest quotidien des consultations de ressources → ADMIN_EMAIL.
    // try/catch isolé : une panne Resend ne doit pas casser les rappels J-1/J-2.
    try {
      const accesses = await selectUndigestedAccesses(env.DB);
      if (accesses.length && apiKey && env.ADMIN_EMAIL) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            from,
            to: env.ADMIN_EMAIL,
            subject: `Ressources : ${accesses.length} consultation(s) récente(s)`,
            html: formatDigestHtml(accesses),
          }),
        });
        // markDigested seulement après envoi réussi (idempotent en cas d'échec)
        if (res.ok) {
          await markDigested(env.DB, accesses.map((a) => a.id));
          // Push FCM vers les admins (best-effort, gardé par le secret)
          if (env.FCM_SERVICE_ACCOUNT) {
            try {
              const tokens = (
                await env.DB.prepare(
                  `SELECT DISTINCT nt.token FROM notification_tokens nt
                   JOIN members m ON m.id = nt.member_id WHERE m.role = 'admin'`,
                ).all()
              ).results.map((r) => r.token);
              if (tokens.length) {
                await sendFcmV1(
                  JSON.parse(env.FCM_SERVICE_ACCOUNT),
                  tokens,
                  "Ressources consultées",
                  `${accesses.length} consultation(s) depuis le dernier récapitulatif`,
                );
              }
            } catch (e) {
              console.error("digest FCM push failed", e);
            }
          }
        }
      }
    } catch (e) {
      console.error("resource digest failed", e);
    }
  },
};
