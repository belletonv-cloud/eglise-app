import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import worker from '../../src/index.js'

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
const migration = readFileSync(new URL('../../migrations/027_page_visibility.sql', import.meta.url), 'utf8')

let env: any
beforeEach(() => {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE members (id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, email TEXT, role TEXT);
    CREATE TABLE member_exceptions (member_id INTEGER, permission TEXT, granted INTEGER, created_at TEXT);
    CREATE TABLE api_logs (method TEXT, path TEXT, status INTEGER, duration INTEGER, error TEXT);
    CREATE TABLE api_rate_limits (row_key TEXT PRIMARY KEY, ip TEXT, path TEXT, window_start TEXT, count INTEGER);
    INSERT INTO members VALUES (1, 'Ada', 'A', 'admin@t.fr', 'admin'), (2, 'Anne', 'A', 'anne@t.fr', 'member'), (3, 'Ed', 'E', 'ed@t.fr', 'editor');
  `)
  db.exec(migration)
  db.exec(migration) // rejouable
  const prepare = (sql: string) => {
    let args: any[] = []
    const stmt = {
      bind(...a: any[]) { args = a; return stmt },
      async first() { return db.prepare(sql).get(...args) ?? null },
      async all() { return { results: db.prepare(sql).all(...args) } },
      async run() { db.prepare(sql).run(...args); return { success: true } },
    }
    return stmt
  }
  env = { DEMO_MODE: '1', DB: { prepare, batch: async (s: any[]) => { for (const x of s) await x.run() } } }
})

const call = (email: string | null, method: string, body?: unknown) =>
  worker.fetch(new Request('https://api.test/api/page-visibility', {
    method,
    headers: { ...(email && { 'x-demo-email': email }), 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : body === undefined ? undefined : JSON.stringify(body),
  }), env).then(async (r: Response) => ({ status: r.status, body: await r.json() as any }))

describe('pages visibles', () => {
  it("l'admin choisit, tout membre connecté lit le choix", async () => {
    expect((await call('anne@t.fr', 'GET')).body.data).toEqual({})
    const pages = { '/songs': 'admins', '/formation': 'leaders', '/annuaire': 'all' }
    expect((await call('admin@t.fr', 'PUT', { pages })).status).toBe(200)
    expect((await call('anne@t.fr', 'GET')).body.data).toEqual({ '/songs': 'admins', '/formation': 'leaders' })
    // Le réglage est remplacé en entier : remettre une page à tous la libère.
    await call('admin@t.fr', 'PUT', { pages: { '/songs': 'all' } })
    expect((await call('anne@t.fr', 'GET')).body.data).toEqual({})
  })

  it("seul l'admin modifie, et il faut être connecté pour lire", async () => {
    for (const who of ['anne@t.fr', 'ed@t.fr'])
      expect((await call(who, 'PUT', { pages: { '/songs': 'admins' } })).status).toBe(403)
    expect((await call(null, 'GET')).status).toBe(401)
  })

  it('refuse les réglages absurdes sans rien changer', async () => {
    await call('admin@t.fr', 'PUT', { pages: { '/songs': 'admins' } })
    const bad = [
      'pas du json', [], { pages: [] }, { pages: 'x' }, { pages: { '/': 'admins' } },
      { pages: { 'songs': 'admins' } }, { pages: { '/songs': 'personne' } }, { pages: { '/songs': null } },
      { pages: { "/x' OR 1=1": 'admins' } }, { pages: { ['/' + 'a'.repeat(200)]: 'admins' } },
      { pages: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`/p${i}`, 'admins'])) },
    ]
    for (const body of bad) expect((await call('admin@t.fr', 'PUT', body)).status, JSON.stringify(body).slice(0, 60)).toBe(400)
    expect((await call('anne@t.fr', 'GET')).body.data).toEqual({ '/songs': 'admins' })
  })
})
