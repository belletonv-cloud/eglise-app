import { describe, it, expect, vi, beforeEach } from 'vitest'

const auth = vi.hoisted(() => ({
  user: { value: { email: 'a@t.fr', getIdToken: async () => 'jeton' } },
  originalUser: { value: null },
  isImpersonating: { value: false },
}))
const showToast = vi.hoisted(() => vi.fn())
vi.mock('../stores/auth', () => auth)
vi.mock('../stores/toast', () => ({ showToast }))

const fetchMock = vi.fn()
let api: typeof import('../utils/api').api

beforeEach(async () => {
  // Module rechargé : le délai entre deux avertissements repart de zéro.
  vi.resetModules()
  localStorage.clear()
  fetchMock.mockReset()
  showToast.mockReset()
  auth.isImpersonating.value = false
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  ;({ api } = await import('../utils/api'))
})

const answer = (status: number, body: unknown = {}) =>
  fetchMock.mockImplementation(async () => new Response(status === 204 ? null : JSON.stringify(body), { status }))

describe('enregistrement', () => {
  it.each([
    ['createMember', () => api.createMember({ first_name: 'A' })],
    ['updateMember', () => api.updateMember(1, { first_name: 'A' })],
    ['deleteMember', () => api.deleteMember(1)],
    ['addTeamMember', () => api.addTeamMember(1, { member_id: 2 })],
    ['removeTeamMember', () => api.removeTeamMember(1, 2)],
    ['updateMemberRole', () => api.updateMemberRole(1, { role: 'pastor' })],
  ])('%s échoue quand le serveur refuse, tombe ou ne répond pas', async (_name, save) => {
    for (const status of [401, 403, 404, 500]) {
      answer(status, { error: 'Forbidden' })
      await expect(save(), String(status)).rejects.toMatchObject({ name: 'ApiError', status })
    }
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(save()).rejects.toMatchObject({ status: 0, message: expect.stringContaining('Connexion impossible') })
  })

  it('transmet le message du serveur pour une saisie invalide', async () => {
    answer(400, { error: 'Le titre est requis' })
    await expect(api.createTeam({})).rejects.toThrow('Le titre est requis')
  })

  it('traite une réponse 204 comme une réussite', async () => {
    answer(204)
    await expect(api.deletePlanTemplate(1)).resolves.toEqual({ success: true })
  })

  it('échoue aussi sous un compte de test', async () => {
    auth.isImpersonating.value = true
    answer(500)
    await expect(api.createTeam({ name: 'x' })).rejects.toMatchObject({ status: 500 })
  })

  it("crée un service depuis un modèle par la route qui existe", async () => {
    answer(201, { id: 9 })
    await api.applyPlanTemplate(4, { date: '2026-12-20' })
    const [url, options] = fetchMock.mock.calls[0]!
    expect(url).toMatch(/\/api\/plan-templates\/4\/apply$/)
    expect(JSON.parse(options.body)).toEqual({ date: '2026-12-20' })
  })
})

describe('adresses', () => {
  it.each([
    ['updateSchedule', () => api.updateSchedule(5, 12, { status: 'confirmed' }), '/api/plans/5/scheduled-people/12'],
    ['removeSchedule', () => api.removeSchedule(5, 12), '/api/plans/5/scheduled-people/12'],
    ['getVolunteerPreferences', () => api.getVolunteerPreferences(7), '/api/volunteer-preferences/7'],
    ['updateVolunteerPreferences', () => api.updateVolunteerPreferences(7, {}), '/api/volunteer-preferences/7'],
    ['removeGroupMember', () => api.removeGroupMember(3, 8), '/api/house-groups/3/members/8'],
  ])('%s', async (_name, call, path) => {
    answer(200)
    await call()
    expect(new URL(fetchMock.mock.calls[0]![0]).pathname).toBe(path)
  })
})

describe('lecture', () => {
  it('ne montre jamais de données fictives en cas de panne, et prévient une fois', async () => {
    answer(500)
    expect(await Promise.all([api.getMembers(), api.getPlans(), api.getStats()])).toEqual([[], [], null])
    expect(showToast).toHaveBeenCalledTimes(1)
  })

  it("reste silencieuse quand l'accès est refusé ou la fiche absente", async () => {
    answer(403)
    expect(await api.getMembers()).toEqual([])
    answer(404)
    expect(await api.getMember(999)).toBeNull()
    expect(showToast).not.toHaveBeenCalled()
  })
})
