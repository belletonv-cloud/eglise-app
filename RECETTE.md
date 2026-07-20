# Environnement de recette (staging isolé)

Objectif : tester **toute la solution** (admin, builder, membres, emails, réservations) sur des URLs dédiées, **sans jamais impacter la production ni les pages vitrines**. Deux dépôts, branche `recette-refonte` dans chacun.

## ✅ Recette eglise-app — EN LIGNE (provisionnée le 20/07/2026)

- **Worker API** : https://eglise-app-recette.belletonv.workers.dev — D1 `eglise-db-recette` (id `4a6e7190-eee0-4608-bb80-aaf641a0ee0e`), seedée (15 membres, 3 équipes, 2 groupes, 4 services), **sans cron**.
- **SPA admin** : https://eglise-app-recette.pages.dev — ajoute `?demo=1` pour explorer en persona admin (mode démo, sans Firebase). Pointe sur le Worker recette (`VITE_API_BASE`).
- Vérifié : la SPA affiche les données du seed recette, pas celles de la prod.

## ⏳ Recette eglise-cieux-ouverts (site + builder) — À FAIRE PAR VICTOR

Bloqué sur la création du projet Firebase recette (seul Victor peut le faire) :
1. Créer le projet Firebase `eglise-cieux-ouverts-recette` (console Firebase) + un service account (clé privée JSON).
2. Me transmettre / configurer les variables recette (voir §3 ci-dessous) — je lance alors le build + `wrangler pages deploy --project-name=eglise-cieux-ouverts-recette`.

## (Optionnel) Secrets du Worker recette

Le Worker recette tourne sans secret (mode démo via `x-demo-email`). Pour tester l'auth Firebase réelle et l'envoi d'emails **sandbox** :
```bash
cd /Users/vic/Projects/eglise-app
volta run --node 22.23.1 -- npx wrangler secret put FIREBASE_PROJECT_ID --env recette   # eglise-cieux-ouverts-recette
volta run --node 22.23.1 -- npx wrangler secret put RESEND_API_KEY --env recette          # clé sandbox
volta run --node 22.23.1 -- npx wrangler secret put EMAIL_FROM --env recette              # recette@example.test
volta run --node 22.23.1 -- npx wrangler secret put ADMIN_EMAIL --env recette             # ton email de test
```

## Principe d'isolation

| Composant | Prod | Recette |
|-----------|------|---------|
| Worker API | `eglise-app` / D1 `eglise-db` | `eglise-app-recette` / D1 `eglise-db-recette` |
| SPA admin | Pages `eglise-app` | Pages `eglise-app-recette` (`VITE_API_BASE` → Worker recette) |
| Site + builder | Pages `eglise-cieux-ouverts` + Firebase prod | Pages `eglise-cieux-ouverts-recette` + **Firebase `eglise-cieux-ouverts-recette`** |
| Cron (digest/rappels) | actif | **désactivé** (pas d'`[triggers]` en recette) |
| Emails | Resend prod | Resend **clé sandbox** + emails `@example.test` |

Aucune ressource recette ne partage de données avec la prod. Le builder recette écrit dans un **projet Firebase distinct** → les vitrines de prod sont physiquement inatteignables depuis la recette.

## Provisionnement (étapes sortantes — OK explicite requis)

Pré-requis : `wrangler whoami` authentifié sur le compte `c6408608…`.

### 1. eglise-app — Worker + D1 recette

```bash
cd /Users/vic/Projects/eglise-app

# a) Créer la base D1 recette, puis coller l'id retourné dans wrangler.toml
#    ([[env.recette.d1_databases]].database_id, remplace REPLACE_AFTER_D1_CREATE)
wrangler d1 create eglise-db-recette

# b) Bootstrap du schéma (base fraîche) — schema.sql sans les 2 ALTER dupliqués,
#    puis migrations et colonnes hors-repo, puis le seed de démo
wrangler d1 execute DB --env recette --remote --file=scripts/_schema-recette.sql   # généré : schema.sql sans l.292-293
for m in 015_runtime_tables 016_indexes_and_rate_limits 022_church_events_links 023_member_space; do
  wrangler d1 execute DB --env recette --remote --file=migrations/$m.sql
done
wrangler d1 execute DB --env recette --remote --command "ALTER TABLE members ADD COLUMN role TEXT DEFAULT 'member'"
wrangler d1 execute DB --env recette --remote --command "CREATE TABLE IF NOT EXISTS church_events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT, location TEXT, start_date TEXT, start_time TEXT, end_date TEXT, end_time TEXT, color TEXT, repeat_period TEXT, image_url TEXT, rsvp_enabled INTEGER DEFAULT 0, source TEXT, status TEXT DEFAULT 'active', link TEXT, ticket_url TEXT, emoji TEXT, created_at TEXT DEFAULT (datetime('now')))"
wrangler d1 execute DB --env recette --remote --file=scripts/seed-recette.sql

# c) Secrets recette (valeurs sandbox/test fournies par Victor)
wrangler secret put FIREBASE_PROJECT_ID --env recette   # eglise-cieux-ouverts-recette OU eglise-app-b81b0
wrangler secret put RESEND_API_KEY --env recette         # clé sandbox Resend
wrangler secret put EMAIL_FROM --env recette             # ex. recette@example.test
wrangler secret put ADMIN_EMAIL --env recette            # ton email de test
wrangler secret put FRONTEND_URL --env recette           # URL Pages recette du site

# d) Déployer le Worker recette
wrangler deploy --env recette
# → https://eglise-app-recette.<sous-domaine>.workers.dev
```

### 2. eglise-app — SPA admin recette

```bash
cd /Users/vic/Projects/eglise-app/frontend
VITE_API_BASE="https://eglise-app-recette.<sous-domaine>.workers.dev" npm run build-only
wrangler pages deploy dist --project-name=eglise-app-recette
```

### 3. eglise-cieux-ouverts — site + builder recette

```bash
cd /Users/vic/Projects/eglise-cieux-ouverts
git checkout recette-refonte
# Victor crée le projet Firebase `eglise-cieux-ouverts-recette` + service account.
# Renseigner les variables recette (Pages env ou build local) :
#   NUXT_PUBLIC_FIREBASE_API_KEY / AUTH_DOMAIN / PROJECT_ID (=eglise-cieux-ouverts-recette) / …
#   NUXT_FIREBASE_PROJECT_ID + NUXT_FIREBASE_CLIENT_EMAIL + NUXT_FIREBASE_PRIVATE_KEY (service account recette)
#   PUBLIC_API_URL = https://eglise-app-recette.<sous-domaine>.workers.dev
npm run build
wrangler pages deploy dist --project-name=eglise-cieux-ouverts-recette
```

## Vérification recette (après provisionnement)

- **Builder** : sur le site recette `?admin=true` → créer/éditer/supprimer une page, drag & drop, sauvegarde. Vérifier que le Firestore **recette** est écrit (console Firebase du projet recette) et la prod inchangée.
- **Membres** : SPA recette → liste, recherche, fiche, groupes.
- **Emails** : composer un envoi à un groupe (clé sandbox → pas d'envoi réel).
- **Réservations** : assigner des membres à un plan, vérifier l'absence de conflit.
- **Logs** : `wrangler tail --env recette` (Worker) + dashboard Pages recette.

## Sécurité

- Emails `@example.test` non routables ; Resend en sandbox.
- Secrets recette distincts des secrets prod.
- Cron désactivé → aucun email automatique depuis la recette.
- Branche `recette-refonte` ; `main` (= prod) n'est jamais touché avant validation + accord explicite (merge + deploy manuels).

## Mise en production (après validation)

Proposée seulement une fois la recette validée : merge `recette-refonte` → `main` dans chaque dépôt (le push déclenche le déploiement CI), avec accord explicite. Les migrations D1 de prod restent manuelles (`--remote`, jamais `d1 migrations apply`).
