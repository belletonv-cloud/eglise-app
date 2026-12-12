// Pages du menu dont l'administrateur choisit qui les voit (« /admin/pages »).
// L'accueil et l'administration n'en font pas partie.
export const PAGE_SECTIONS = {
  general: [
    { path: "/checkin", icon: "✅", label: "menu.checkin" },
    { path: "/historique", icon: "📜", label: "menu.history" },
  ],
  planning: [
    { path: "/calendar", icon: "📅", label: "menu.calendar" },
    { path: "/plans", icon: "📋", label: "menu.services" },
    { path: "/plan-templates", icon: "📄", label: "menu.templates" },
  ],
  people: [
    { path: "/members", icon: "👥", label: "menu.members" },
    { path: "/teams", icon: "🎪", label: "menu.teams" },
    { path: "/annuaire", icon: "📖", label: "menu.directory" },
    { path: "/house-groups", icon: "🏠", label: "menu.groups" },
  ],
  formation: [
    { path: "/formation", icon: "🎓", label: "menu.my_courses" },
    { path: "/formation/gestion", icon: "🧑‍🏫", label: "menu.manage_courses" },
  ],
  music: [
    { path: "/songs", icon: "🎵", label: "menu.songs" },
    { path: "/music-stand", icon: "🎼", label: "menu.music_stand" },
  ],
  communication: [
    { path: "/annonces", icon: "📢", label: "menu.announcements" },
    { path: "/email", icon: "📧", label: "menu.emails" },
    { path: "/sondages", icon: "📊", label: "menu.polls" },
    { path: "/resources", icon: "📚", label: "menu.resources" },
    { path: "/requests", icon: "🙋", label: "menu.requests" },
    { path: "/youtube", icon: "▶️", label: "menu.youtube" },
    { path: "/events", icon: "📅", label: "menu.events" },
  ],
} as const;

export type PageSection = keyof typeof PAGE_SECTIONS;
export type Audience = "all" | "leaders" | "admins";
export const AUDIENCES: Audience[] = ["all", "leaders", "admins"];
export type PageSettings = Record<string, Audience>;

// Rôles sans responsabilité particulière : tous les autres sont « responsables ».
const PLAIN_ROLES = ["member", "volunteer", "viewer", "guest"];

// Réglage qui s'applique à une adresse : celui de la page la plus précise
// qui la contient (/formation/gestion/3 suit « /formation/gestion »).
export function audienceOf(path: string, settings: PageSettings): Audience {
  let best = "";
  for (const page of Object.keys(settings))
    if ((path === page || path.startsWith(page + "/")) && page.length > best.length) best = page;
  return best ? settings[best]! : "all";
}

export const isLeaderRole = (role: string | null | undefined) => !!role && !PLAIN_ROLES.includes(role);

// L'administrateur voit tout, pour pouvoir toujours défaire son réglage.
export function canSeePage(path: string, role: string | null | undefined, settings: PageSettings): boolean {
  if (role === "admin") return true;
  const audience = audienceOf(path, settings);
  if (audience === "admins") return false;
  if (audience === "leaders") return !!role && !PLAIN_ROLES.includes(role);
  return true;
}
