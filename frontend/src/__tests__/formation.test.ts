import { describe, it, expect, vi, beforeEach } from 'vitest'

const authenticatedFetch = vi.fn()
vi.mock('../utils/api', () => ({ authenticatedFetch: (...a: unknown[]) => authenticatedFetch(...a), getApiBase: () => 'http://api' }))

import { errorText, formationFetch, summarize, videoSource } from '../utils/formation'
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

it('les textes existent dans les deux langues', () => {
  expect(Object.keys((en as any).formation)).toEqual(Object.keys((fr as any).formation))
})
