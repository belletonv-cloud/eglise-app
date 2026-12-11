import { describe, it, expect, vi, beforeEach } from 'vitest'
import worker from '../../src/index.js'
import { routes0, routes2, routes3 } from '../../src/routes/index.js'

const ADMIN = { id: 1, email: 'admin@test.fr', role: 'admin' }
const MEMBER = { id: 2, email: 'membre@test.fr', role: 'member' }

// D1 minimal : retrouve un membre par email, répond vide au reste.
function createEnv(extra = {}) {
  const queries: string[] = []
  const DB = {
    prepare(sql: string) {
      queries.push(sql)
      let args: unknown[] = []
      const stmt = {
        bind(...a: unknown[]) { args = a; return stmt },
        async first() {
          if (/FROM members WHERE email = \?/.test(sql))
            return [ADMIN, MEMBER].find((m) => m.email === args[0]) ?? null
          return null
        },
        async all() { return { results: [] } },
        async run() { return { success: true, meta: {} } },
      }
      return stmt
    },
  }
  return { DB, DEV_AUTH_SECRET: 's3cret', queries, ...extra }
}

const call = (path: string, env: object, headers = {}, method = 'GET') =>
  worker.fetch(new Request(`https://api.test${path}`, { method, headers }), env as any)

const as = (email: string) => ({ 'X-Auth-Secret': 's3cret', 'x-user-email': email })

const PUBLIC = [
  'GET /api/health',
  'GET /api/church-events',
  'GET /api/church-events/1',
  'GET /api/church-events/1/exceptions',
  'GET /api/public/plans/1',
  'GET /api/invitations/1',
  'POST /api/invitations/1/redeem',
  'POST /api/oneclick',
  'POST /api/webhook/incoming/1',
  'POST /api/pco-sync',
]

const ALL = [...routes0, ...routes2, ...routes3].map((r: any) => {
  const path = r.pattern.source.replace(/^\^|\$$/g, '').replace(/\\\//g, '/').replace(/\(\[\^\/\]\+\)/g, '1')
  return `${r.method} ${path}`
})

describe('accès sans connexion', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })

  it('couvre bien toutes les routes déclarées', () => {
    expect(ALL.length).toBeGreaterThan(140)
    for (const p of PUBLIC) expect(ALL).toContain(p)
  })

  it.each(ALL.filter((r) => !PUBLIC.includes(r)))('%s est refusée', async (r) => {
    const [method, path] = r.split(' ')
    const res = await call(path, createEnv(), {}, method)
    expect([401, 403]).toContain(res.status)
  })

  it('garde l’agenda public ouvert', async () => {
    expect((await call('/api/church-events', createEnv())).status).toBe(200)
  })

  it('laisse passer un membre connecté', async () => {
    expect((await call('/api/search?q=dupont', createEnv(), as(MEMBER.email))).status).toBe(200)
  })
})

describe('x-demo-email', () => {
  it('ne donne aucun accès sans connexion réelle et ne crée pas de compte', async () => {
    for (const email of [ADMIN.email, 'admin@inconnu.fr']) {
      const env = createEnv()
      expect((await call('/api/me', env, { 'x-demo-email': email })).status).toBe(401)
      expect(env.queries.some((q) => /INSERT INTO members/.test(q))).toBe(false)
    }
  })

  it('est refusé à un simple membre', async () => {
    const res = await call('/api/me', createEnv(), { ...as(MEMBER.email), 'x-demo-email': ADMIN.email })
    expect(res.status).toBe(401)
  })

  it('permet à un admin connecté de voir l’app comme un membre', async () => {
    const res = await call('/api/me', createEnv(), { ...as(ADMIN.email), 'x-demo-email': MEMBER.email })
    expect(res.status).toBe(200)
    expect((await res.json() as any).email).toBe(MEMBER.email)
  })

  it('reste disponible en démo locale avec DEMO_MODE=1', async () => {
    const res = await call('/api/me', createEnv({ DEMO_MODE: '1' }), { 'x-demo-email': ADMIN.email })
    expect(res.status).toBe(200)
  })
})
