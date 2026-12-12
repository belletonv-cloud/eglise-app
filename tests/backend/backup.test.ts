import { describe, it, expect, beforeEach } from 'vitest'
import { createRequire } from 'node:module'
import worker from '../../src/index.js'
import { KEEP, runBackup } from '../../src/backup.js'

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')

// KV en mémoire, avec la pagination de list() comme le vrai.
function memoryKv() {
  const store = new Map<string, any>()
  return {
    store,
    async put(k: string, v: any) { store.set(k, v) },
    async delete(k: string) { store.delete(k) },
    async get(k: string, type?: string) {
      const v = store.get(k)
      if (v === undefined) return null
      return type === 'json' ? JSON.parse(v) : v
    },
    async list({ prefix = '', cursor }: { prefix?: string; cursor?: string }) {
      const all = [...store.keys()].filter((k) => k.startsWith(prefix)).sort()
      const start = cursor ? Number(cursor) : 0
      const keys = all.slice(start, start + 3).map((name) => ({ name }))
      const done = start + 3 >= all.length
      return { keys, list_complete: done, cursor: done ? undefined : String(start + 3) }
    },
  }
}

let env: any
beforeEach(() => {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE members (id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, email TEXT, role TEXT);
    CREATE TABLE member_exceptions (member_id INTEGER, permission TEXT, granted INTEGER, created_at TEXT);
    CREATE TABLE api_logs (method TEXT, path TEXT, status INTEGER, duration INTEGER, error TEXT);
    CREATE TABLE api_rate_limits (row_key TEXT PRIMARY KEY, ip TEXT, path TEXT, window_start TEXT, count INTEGER);
    CREATE TABLE "notes à part" (id INTEGER PRIMARY KEY, body TEXT);
    INSERT INTO members VALUES (1, 'Ada', 'A', 'admin@t.fr', 'admin'), (2, 'Anne', 'A', 'anne@t.fr', 'member');
    INSERT INTO api_logs VALUES ('GET', '/x', 200, 1, NULL);
  `)
  const insert = db.prepare('INSERT INTO "notes à part" (body) VALUES (?)')
  for (let i = 0; i < 1203; i++) insert.run(`note ${i} ` + 'é'.repeat(50))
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
  env = { DEMO_MODE: '1', DB: { prepare }, BACKUPS: memoryKv() }
})

const call = (email: string, method: string, path = '/api/admin/backups') =>
  worker.fetch(new Request(`https://api.test${path}`, { method, headers: { 'x-demo-email': email } }), env)

describe('sauvegarde', () => {
  it('copie chaque table, sans les journaux, et se relit à l’identique', async () => {
    expect((await call('admin@t.fr', 'POST')).status).toBe(201)
    const [backup] = (await (await call('admin@t.fr', 'GET')).json() as any).data
    expect(Object.keys(backup.tables).sort()).toEqual(['member_exceptions', 'members', 'notes à part'])
    expect(backup.tables['notes à part'].rows).toBe(1203)

    const res = await call('admin@t.fr', 'GET', `/api/admin/backups/${backup.date}`)
    expect(res.headers.get('Content-Disposition')).toContain(`eglise-sauvegarde-${backup.date}.json`)
    const full = await res.json() as any
    expect(full.tables.members.map((m: any) => m.email)).toEqual(['admin@t.fr', 'anne@t.fr'])
    expect(full.tables['notes à part']).toHaveLength(1203)
    expect(full.tables['notes à part'][1202].body).toMatch(/^note 1202 é/)
    expect(full.tables.member_exceptions).toEqual([])
  })

  it(`garde les ${KEEP} dernières, et une seconde le même jour remplace la première`, async () => {
    for (let week = 0; week < KEEP + 2; week++) await runBackup(env, new Date(Date.UTC(2026, 0, 4 + 7 * week, 8)))
    await runBackup(env, new Date(Date.UTC(2026, 0, 4 + 7 * (KEEP + 1), 9)))
    const { data } = await (await call('admin@t.fr', 'GET')).json() as any
    expect(data).toHaveLength(KEEP)
    expect(data[0].created_at).toBe('2026-04-05T09:00:00.000Z')
    expect([...env.BACKUPS.store.keys()].some((k: string) => k.startsWith('2026-01-04/'))).toBe(false)
  })

  it('est réservée aux administrateurs', async () => {
    for (const method of ['GET', 'POST']) expect((await call('anne@t.fr', method)).status).toBe(403)
    expect((await call('anne@t.fr', 'GET', '/api/admin/backups/2026-01-04')).status).toBe(403)
    expect((await call('admin@t.fr', 'GET', '/api/admin/backups/hier')).status).toBe(400)
    expect((await call('admin@t.fr', 'GET', '/api/admin/backups/2020-01-01')).status).toBe(404)
  })

  it('se lance le dimanche avec le cron quotidien, pas les autres jours', async () => {
    const scheduled = (iso: string) => worker.scheduled({ scheduledTime: Date.parse(iso) } as any, env).catch(() => {})
    await scheduled('2026-12-14T08:00:00Z') // lundi
    expect(env.BACKUPS.store.size).toBe(0)
    await scheduled('2026-12-13T08:00:00Z') // dimanche
    expect(env.BACKUPS.store.has('2026-12-13/index')).toBe(true)
  })
})
