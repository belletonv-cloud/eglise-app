// Le site public de l'église. Il se modifie dans sa propre administration, pas dans l'app.
export const SITE_URL = "https://www.cieuxouverts.bzh";

// Ouvre une page du site en mode édition, en passant par la connexion si besoin.
export function siteAdminLink(path: string): string {
  return `${SITE_URL}/admin?redirect=${encodeURIComponent(`${path}?admin=true`)}`;
}
