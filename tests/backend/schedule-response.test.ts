import { describe, it, expect, beforeEach } from 'vitest'
import { createRequire } from 'node:module'
import worker from '../../src/index.js'

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')

let db: any, env: any
beforeEach(() => {
  db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE members (id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, email TEXT, phone TEXT, role TEXT);
    CREATE TABLE member_exceptions (member_id INTEGER, permission TEXT, granted INTEGER, created_at TEXT);
    CREATE TABLE api_logs (method TEXT, path TEXT, status INTEGER, duration INTEGER, error TEXT);
    CREATE TABLE api_rate_limits (row_key TEXT PRIMARY KEY, ip TEXT, path TEXT, window_start TEXT, count INTEGER);
    CREATE TABLE teams (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE scheduled_people (id INTEGER PRIMARY KEY, plan_id INTEGER, member_id INTEGER, team_id INTEGER, position TEXT, status TEXT);
    INSERT INTO members VALUES (1,'Anne','A','anne@t.fr',NULL,'member'), (2,'Marc','M','marc@t.fr',NULL,'member'), (3,'Sam','S','sam@t.fr',NULL,'scheduler');
    INSERT INTO scheduled_people VALUES (10, 5, 1, NULL, 'Son', 'pending');
  `)
  const prepare = (sql: string) => {
    let args: any[] = []
    const stmt = {
      bind(...a: any[]) { args = a; return stmt },
      async first() { return db.prepare(sql).get(...args) ?? null },
      async all() { return { results: db.prepare(sql).all(...args) } },
      async run() { const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } } },
    }
    return stmt
  }
  env = { DEMO_MODE: '1', DB: { prepare } }
})

const call = (who: string, body: unknown, method = 'PUT') =>
  worker.fetch(new Request('https://api.test/api/plans/5/scheduled-people/10', {
    method,
    headers: { 'Content-Type': 'application/json', ...(who ? { 'x-demo-email': `${who}@t.fr` } : {}) },
    ...(method === 'PUT' ? { body: JSON.stringify(body) } : {}),
  }), env)
const row = () => ({ ...db.prepare('SELECT status, position FROM scheduled_people WHERE id = 10').get() })

describe('réponse à une convocation', () => {
  it('un membre accepte ou refuse la sienne', async () => {
    expect((await call('anne', { status: 'declined' })).status).toBe(200)
    expect(row()).toEqual({ status: 'declined', position: 'Son' })
  })

  it.each([
    ["celle d'un autre", 'marc', { status: 'confirmed' }, 'PUT', 403],
    ['son poste', 'anne', { status: 'confirmed', position: 'Chant' }, 'PUT', 403],
    ['sans être connecté', '', { status: 'confirmed' }, 'PUT', 401],
    ['une suppression', 'anne', null, 'DELETE', 403],
  ])('refuse : %s', async (_n, who, body, method, status) => {
    expect((await call(who, body, method)).status).toBe(status)
    expect(row()).toEqual({ status: 'pending', position: 'Son' })
  })

  it('un planificateur modifie tout', async () => {
    expect((await call('sam', { status: 'confirmed', position: 'Chant' })).status).toBe(200)
    expect(row()).toEqual({ status: 'confirmed', position: 'Chant' })
  })
})
