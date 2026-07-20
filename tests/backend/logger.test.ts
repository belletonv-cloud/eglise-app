import { describe, it, expect, vi } from 'vitest'
import { logApiCall } from '../../src/logger.js'

function createMockEnv() {
  const run = vi.fn().mockResolvedValue({})
  const bind = vi.fn(() => ({ run }))
  const prepare = vi.fn(() => ({ bind }))
  return { env: { DB: { prepare } }, bind, prepare, run }
}

describe('logApiCall — attribution d\'acteur', () => {
  it('enregistre member_id et actor_email quand un acteur est fourni', async () => {
    const { env, bind } = createMockEnv()
    const request = new Request('http://localhost/api/members/5', { method: 'DELETE' })
    const response = new Response(null, { status: 204 })

    await logApiCall(request, env, response, 12, null, { id: 7, email: 'admin@test.com' })

    expect(bind).toHaveBeenCalledWith(
      'DELETE', '/api/members/5', 204, 12, null, 7, 'admin@test.com',
    )
  })

  it('enregistre NULL pour member_id/actor_email quand aucun acteur (GET public)', async () => {
    const { env, bind } = createMockEnv()
    const request = new Request('http://localhost/api/church-events', { method: 'GET' })
    const response = new Response('[]', { status: 200 })

    await logApiCall(request, env, response, 5, null, null)

    expect(bind).toHaveBeenCalledWith(
      'GET', '/api/church-events', 200, 5, null, null, null,
    )
  })

  it('capture le texte de la réponse en erreur, avec acteur attribué', async () => {
    const { env, bind } = createMockEnv()
    const request = new Request('http://localhost/api/members', { method: 'POST' })
    const response = new Response(JSON.stringify({ error: 'Validation failed' }), { status: 400 })

    await logApiCall(request, env, response, 3, null, { id: 1, email: 'a@b.com' })

    const call = bind.mock.calls[0]
    expect(call[4]).toContain('Validation failed')
    expect(call[5]).toBe(1)
    expect(call[6]).toBe('a@b.com')
  })

  it("gère un acteur sans email (member_id renseigné, actor_email null)", async () => {
    const { env, bind } = createMockEnv()
    const request = new Request('http://localhost/api/plans', { method: 'GET' })
    const response = new Response('[]', { status: 200 })

    await logApiCall(request, env, response, 2, null, { id: 3, email: null })

    expect(bind).toHaveBeenCalledWith(
      'GET', '/api/plans', 200, 2, null, 3, null,
    )
  })
})
