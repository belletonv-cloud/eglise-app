// Navigation admin pilotée par la donnée — remplace ~300 lignes de template
// répété dans App.vue. Chaque item peut être conditionné par une `gate`
// (clé résolue en booléen dans App.vue via les computeds de permission).
//
// Ajouter/déplacer une entrée = éditer ce tableau (une seule source de vérité).

export type NavGate =
  | 'canSeePlanTemplates'
  | 'localIsAdmin'
  | 'canManageMembersMenu'
  | 'canEditContentMenu'
  | 'localIsScheduler'

export interface NavItem {
  to: string
  icon: string
  labelKey: string
  gate?: NavGate
  exact?: boolean
}

export interface NavSection {
  key: string
  titleKey: string
  collapsible: boolean
  gate?: 'showAdminSection'
  items: NavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
  {
    key: 'general',
    titleKey: 'menu.section_general',
    collapsible: false,
    items: [
      { to: '/', icon: '📊', labelKey: 'menu.dashboard', exact: true },
      { to: '/checkin', icon: '✅', labelKey: 'menu.checkin' },
      { to: '/historique', icon: '📜', labelKey: 'menu.history' },
    ],
  },
  {
    key: 'planning',
    titleKey: 'menu.section_planning',
    collapsible: true,
    items: [
      { to: '/calendar', icon: '📅', labelKey: 'menu.calendar' },
      { to: '/plans', icon: '📋', labelKey: 'menu.services' },
      { to: '/plan-templates', icon: '📄', labelKey: 'menu.templates', gate: 'canSeePlanTemplates' },
    ],
  },
  {
    key: 'people',
    titleKey: 'menu.section_people',
    collapsible: true,
    items: [
      { to: '/members', icon: '👥', labelKey: 'menu.members' },
      { to: '/teams', icon: '🎪', labelKey: 'menu.teams' },
      { to: '/annuaire', icon: '📖', labelKey: 'menu.directory' },
      { to: '/house-groups', icon: '🏠', labelKey: 'menu.groups' },
    ],
  },
  {
    key: 'music',
    titleKey: 'menu.section_music',
    collapsible: true,
    items: [
      { to: '/songs', icon: '🎵', labelKey: 'menu.songs' },
      { to: '/music-stand', icon: '🎼', labelKey: 'menu.music_stand' },
    ],
  },
  {
    key: 'communication',
    titleKey: 'menu.section_communication',
    collapsible: true,
    items: [
      { to: '/annonces', icon: '📢', labelKey: 'menu.announcements' },
      { to: '/email', icon: '📧', labelKey: 'menu.emails' },
      { to: '/messages', icon: '💬', labelKey: 'menu.inbox' },
      { to: '/sondages', icon: '📊', labelKey: 'menu.polls' },
      { to: '/requests', icon: '🙋', labelKey: 'menu.requests' },
      { to: '/resources', icon: '📚', labelKey: 'menu.resources' },
    ],
  },
  {
    key: 'content',
    titleKey: 'menu.section_content',
    collapsible: true,
    items: [
      { to: '/youtube', icon: '▶️', labelKey: 'menu.youtube' },
      { to: '/events', icon: '📆', labelKey: 'menu.events' },
    ],
  },
  {
    key: 'admin',
    titleKey: 'menu.section_admin',
    collapsible: true,
    gate: 'showAdminSection',
    items: [
      { to: '/admin', icon: '⚙️', labelKey: 'menu.admin', gate: 'localIsAdmin' },
      { to: '/admin/roles', icon: '🛡️', labelKey: 'menu.admin_roles', gate: 'localIsAdmin' },
      { to: '/admin/members', icon: '👥', labelKey: 'menu.admin_members', gate: 'canManageMembersMenu' },
      { to: '/admin/content', icon: '📝', labelKey: 'menu.content', gate: 'canEditContentMenu' },
      { to: '/apps', icon: '🧩', labelKey: 'menu.apps', gate: 'localIsAdmin' },
      { to: '/conflicts', icon: '⚠️', labelKey: 'menu.conflicts', gate: 'localIsScheduler' },
      { to: '/webhooks', icon: '🔗', labelKey: 'menu.webhooks', gate: 'localIsAdmin' },
      { to: '/logs', icon: '📋', labelKey: 'menu.logs', gate: 'localIsAdmin' },
      { to: '/pco-sync', icon: '🔄', labelKey: 'menu.pco_sync', gate: 'localIsAdmin' },
    ],
  },
]
