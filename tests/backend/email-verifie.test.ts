import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import worker from '../../src/index.js'

const PROJECT = 'eglise-cieux-ouverts'
const b64 = (d: string | ArrayBuffer) =>
  Buffer.from(d as any).toString('base64url')

let keys: CryptoKeyPair

// Jeton signé par une vraie clé RSA, dont la partie publique est servie à la
// place des clés de Google : la vérification de signature est donc exercée.
async function token(claims: object) {
  const now = Math.floor(Date.now() / 1000)
  const head = b64(JSON.stringify({ alg: 'RS256', kid: 'k1' }))
  const body = b64(JSON.stringify({
    iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT,
    sub: 'u1', iat: now, exp: now + 3600, ...claims,
  }))
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${head}.${body}`))
  return `${head}.${body}.${b64(sig)}`
}

function createEnv() {
  const writes: string[] = []
  const DB = {
    prepare(sql: string) {
      let args: unknown[] = []
      const stmt = {
        bind(...a: unknown[]) { args = a; return stmt },
        async first() {
          return /FROM members WHERE email = \?/.test(sql) && args[0] === 'admin@test.fr'
            ? { id: 1, email: 'admin@test.fr', role: 'admin' } : null
        },
        async all() { return { results: [] } },
        async run() { if (/members/.test(sql)) writes.push(sql); return { success: true, meta: {} } },
      }
      return stmt
    },
  }
  return { DB, writes }
}

const call = async (path: string, claims: object, env = createEnv(), method = 'GET') =>
  worker.fetch(new Request(`https://api.test${path}`, {
    method, headers: { Authorization: `Bearer ${await token(claims)}` },
  }), env as any)

describe('adresse e-mail vérifiée', () => {
  beforeAll(async () => {
    keys = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true, ['sign', 'verify']) as CryptoKeyPair
    const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey)
    vi.stubGlobal('fetch', async () => Response.json({ keys: [{ ...jwk, kid: 'k1' }] }))
  })
  afterAll(() => vi.unstubAllGlobals())

  it('accepte une adresse vérifiée', async () => {
    const res = await call('/api/me', { email: 'admin@test.fr', email_verified: true })
    expect(res.status).toBe(200)
    expect((await res.json() as any).role).toBe('admin')
  })

  it.each([[false], [undefined], ['true']])('refuse email_verified=%s, en lecture comme en écriture', async (v) => {
    for (const method of ['GET', 'POST']) {
      const res = await call('/api/members', { email: 'admin@test.fr', email_verified: v }, createEnv(), method)
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: 'email_not_verified' })
    }
  })

  it('ne crée pas de membre pour une adresse non vérifiée', async () => {
    const env = createEnv()
    await call('/api/me', { email: 'inconnu@test.fr', email_verified: false }, env)
    await call('/api/pco-sync', { email: 'inconnu@test.fr', email_verified: false }, env, 'POST')
    expect(env.writes).toEqual([])
  })

  it('laisse l’agenda public lisible', async () => {
    expect((await call('/api/church-events', { email: 'x@test.fr', email_verified: false })).status).toBe(200)
  })
})
