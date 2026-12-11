import { describe, it, expect, vi, beforeEach } from 'vitest'

const authenticatedFetch = vi.fn()
vi.mock('../utils/api', () => ({ authenticatedFetch: (...a: unknown[]) => authenticatedFetch(...a), getApiBase: () => 'http://api' }))

import { errorText, formationFetch, groupLearners, summarize, videoSource, courseToContinue, mailto } from '../utils/formation'
import fr from '../locales/fr'
import en from '../locales/en'

const yt = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0'

describe('videoSource', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x', yt],
    ['https://youtu.be/dQw4w9WgXcQ?t=90', `${yt}&start=90`],
    ['https://m.youtube.com/live/dQw4w9WgXcQ', yt],
    ['https://vimeo.com/123456/abcdef12', 'https://player.vimeo.com/video/123456?h=abcdef12'],
  ])('intègre %s', (url, src) => expect(videoSource(url)).toEqual({ kind: 'iframe', src }))

  it('lit un fichier, renvoie un lien pour le reste, et refuse le non-http', () => {
    expect(videoSource('https://x.fr/a.mp4?k=1')?.kind).toBe('file')
    expect(videoSource('https://www.youtube.com/@eglise')?.kind).toBe('link')
    expect(videoSource('javascript:alert(1)')).toBeNull()
    expect(videoSource('')).toBeNull()
  })
})

describe('formationFetch', () => {
  beforeEach(() => authenticatedFetch.mockReset())
  const t = (k: string) => k
  const fail = async () => errorText(await formationFetch('GET', '/x').catch((e) => e), t)

  it('signale chaque échec au lieu de simuler un succès', async () => {
    authenticatedFetch.mockResolvedValueOnce(Response.json({ error: 'Le titre est requis' }, { status: 400 }))
    expect(await fail()).toBe('Le titre est requis')
    authenticatedFetch.mockResolvedValueOnce(new Response('panne', { status: 500 }))
    expect(await fail()).toBe('formation.error')
    authenticatedFetch.mockResolvedValueOnce(Response.json({ error: 'Forbidden' }, { status: 403 }))
    expect(await fail()).toBe('formation.forbidden')
    authenticatedFetch.mockRejectedValueOnce(new TypeError('réseau'))
    expect(await fail()).toBe('formation.offline')
  })
})

describe('summarize', () => {
  const learner = (over = {}) => ({
    member_id: 1, first_name: 'A', last_name: 'B', enrolled_at: '2026-01-01 00:00:00', last_seen_at: null as string | null,
    progress: [
      { lesson_id: 1, attempts: 0, best_score: null, completed_at: '2026-01-02 00:00:00' },
      { lesson_id: 2, attempts: 2, best_score: 60, completed_at: null as string | null },
    ], ...over,
  })
  const now = new Date('2026-01-20T00:00:00Z')

  it('compte les leçons terminées et repère les inactifs', () => {
    expect(summarize(learner(), 2, now)).toEqual({ done: 1, finished: false, percent: 50, score: 60, inactive: true })
    expect(summarize(learner({ last_seen_at: '2026-01-15 00:00:00' }), 2, now).inactive).toBe(false)
    expect(summarize(learner(), 1, now)).toMatchObject({ finished: true, inactive: false })
  })
})

describe('groupLearners', () => {
  const now = new Date('2026-02-01T00:00:00Z')
  const e = (member_id: number, first_name: string, done_count: number, last_seen_at: string | null, over = {}) => ({
    member_id, first_name, last_name: '', course_id: 1, course_title: 'C', enrolled_at: '2026-01-01 00:00:00', last_seen_at, lesson_count: 4, done_count, ...over,
  })
  const statuses = (...rows: ReturnType<typeof e>[]) => groupLearners(rows, now).map((p) => `${p.name}:${p.status}`)

  it('place les personnes à relancer en premier', () => {
    expect(statuses(
      e(1, 'Fini', 4, '2026-01-02 00:00:00'), e(2, 'Actif', 2, '2026-01-31 00:00:00'),
      e(3, 'Zoé', 1, '2026-01-10 00:00:00'), e(4, 'Élie', 0, null), e(5, 'Neuf', 0, null, { enrolled_at: '2026-01-30 00:00:00' }),
    )).toEqual(['Élie:inactive', 'Zoé:inactive', 'Neuf:not_started', 'Actif:in_progress', 'Fini:finished'])
  })

  it('regroupe les cours d’une personne et garde le statut le plus urgent', () => {
    const [p, ...rest] = groupLearners([e(1, 'A', 4, '2026-01-31 00:00:00'), e(1, 'A', 1, '2026-01-02 00:00:00', { course_id: 2 })], now)
    expect(rest).toEqual([])
    expect(p).toMatchObject({ status: 'inactive', courses: [{ status: 'finished' }, { status: 'inactive' }] })
  })

  it('ne relance personne pour un cours sans leçon', () => {
    expect(statuses(e(1, 'A', 0, null, { lesson_count: 0 }))).toEqual(['A:not_started'])
  })
})

it('les textes existent dans les deux langues', () => {
  expect(Object.keys((en as any).formation)).toEqual(Object.keys((fr as any).formation))
})

describe("reprise depuis l'accueil", () => {
  const c = (id: number, done_count: number, over = {}) => ({ id, title: 'C', description: null, enrolled: true, lesson_count: 4, done_count, ...over })

  it('propose le cours le plus avancé parmi ceux à finir', () => {
    expect(courseToContinue([c(1, 0), c(2, 3), c(3, 4)])?.id).toBe(2)
  })

  it('ne propose ni un cours terminé, ni vide, ni sans inscription', () => {
    expect(courseToContinue([c(1, 4), c(2, 0, { lesson_count: 0 }), c(3, 0, { enrolled: false })])).toBeUndefined()
  })
})

it("prépare un e-mail dont l'adresse et le texte restent intacts", () => {
  const url = new URL(mailto('anne+test@t.fr', 'Cours : A & B ?', 'Bonjour,\nà bientôt'))
  expect(decodeURIComponent(url.pathname)).toBe('anne+test@t.fr')
  expect(url.searchParams.get('subject')).toBe('Cours : A & B ?')
  expect(url.searchParams.get('body')).toBe('Bonjour,\r\nà bientôt')
})

describe('pages visibles', async () => {
  const { audienceOf, canSeePage } = await import('../utils/pages')
  const settings = { '/formation': 'leaders', '/formation/gestion': 'admins', '/songs': 'admins' } as const

  it('applique le réglage de la page la plus précise', () => {
    expect(audienceOf('/formation/3', settings)).toBe('leaders')
    expect(audienceOf('/formation/gestion/3', settings)).toBe('admins')
    expect(audienceOf('/songs-old', settings)).toBe('all')
    expect(audienceOf('/annuaire', settings)).toBe('all')
  })

  it("laisse tout voir à l'admin, et rien de réservé à un rôle inconnu", () => {
    expect(canSeePage('/songs', 'admin', settings)).toBe(true)
    expect(canSeePage('/formation/1', 'scheduler', settings)).toBe(true)
    for (const role of ['member', 'guest', null, undefined]) expect(canSeePage('/formation', role, settings)).toBe(false)
    expect(canSeePage('/annuaire', null, settings)).toBe(true)
  })
})
