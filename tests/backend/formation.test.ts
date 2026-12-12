import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import worker from '../../src/index.js'

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
const migration = ['025_formation', '026_formation_messages']
  .map((f) => readFileSync(new URL(`../../migrations/${f}.sql`, import.meta.url), 'utf8')).join('\n')

// D1 remplacé par un vrai SQLite en mémoire : le SQL et la migration sont exercés.
function createEnv() {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE members (id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, email TEXT, role TEXT, membership_type TEXT);
    CREATE TABLE member_exceptions (member_id INTEGER, permission TEXT, granted INTEGER, created_at TEXT);
    CREATE TABLE api_logs (method TEXT, path TEXT, status INTEGER, duration INTEGER, error TEXT);
    CREATE TABLE api_rate_limits (row_key TEXT PRIMARY KEY, ip TEXT, path TEXT, window_start TEXT, count INTEGER);
    CREATE TABLE group_members (group_id INTEGER, member_id INTEGER);
    CREATE TABLE team_members (team_id INTEGER, member_id INTEGER);
    INSERT INTO members VALUES
      (1, 'Paul', 'Pasteur', 'pasteur@t.fr', 'pastor', 'staff'),
      (2, 'Anne', 'Apprenante', 'anne@t.fr', 'member', 'member'),
      (3, 'Marc', 'Membre', 'marc@t.fr', 'member', 'member'),
      (4, 'Ed', 'Editeur', 'ed@t.fr', 'editor', 'member');
    INSERT INTO group_members VALUES (7, 2), (7, 3);
  `)
  db.exec(migration)
  db.exec(migration) // rejouable
  const prepare = (sql: string) => {
    let args: any[] = []
    const stmt = {
      bind(...a: any[]) { args = a; return stmt },
      async first() { return db.prepare(sql).get(...args) ?? null },
      async all() { return { results: db.prepare(sql).all(...args) } },
      async run() {
        const r = db.prepare(sql).run(...args)
        return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }
      },
    }
    return stmt
  }
  return { DEMO_MODE: '1', DB: { prepare, batch: async (s: any[]) => { const out = []; for (const x of s) out.push(await x.run()); return out } } }
}

let env: ReturnType<typeof createEnv>
const as = (email: string) => async (method: string, path: string, body?: unknown) => {
  const res = await worker.fetch(new Request(`https://api.test${path}`, {
    method,
    headers: { 'x-demo-email': email, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env as any)
  return { status: res.status, body: await res.json() as any }
}
const pasteur = as('pasteur@t.fr'), anne = as('anne@t.fr'), marc = as('marc@t.fr')

const quiz = [
  { question: 'Q1', choices: ['a', 'b'], answer: 1, explanation: 'parce que b' },
  { question: 'Q2', choices: ['a', 'b', 'c'], answer: 0 },
]

// Cours publié, une leçon simple et une leçon avec quiz, Anne inscrite.
async function seed(course = {}) {
  const c = (await pasteur('POST', '/api/courses', { title: 'École du disciple', published: true, ...course })).body
  const l1 = (await pasteur('POST', `/api/courses/${c.id}/lessons`, { title: 'L1', video_url: 'https://youtu.be/abcdefghijk' })).body
  const l2 = (await pasteur('POST', `/api/courses/${c.id}/lessons`, { title: 'L2', quiz, pass_score: 100 })).body
  await pasteur('POST', `/api/courses/${c.id}/learners`, { target_type: 'members', member_ids: [2] })
  return { c, l1, l2 }
}

beforeEach(() => { env = createEnv() })

describe('droits', () => {
  it('réserve la gestion aux pasteurs et admins', async () => {
    const { c, l1 } = await seed()
    for (const who of [anne, as('ed@t.fr')]) {
      for (const [m, p, b] of [
        ['GET', '/api/courses'], ['GET', `/api/courses/${c.id}`], ['GET', `/api/courses/${c.id}/learners`],
        ['POST', '/api/courses', { title: 'x' }], ['PUT', `/api/courses/${c.id}`, { title: 'x' }],
        ['DELETE', `/api/courses/${c.id}`], ['POST', `/api/courses/${c.id}/learners`, { member_ids: [2] }],
        ['PUT', `/api/course-lessons/${l1.id}`, { title: 'x' }], ['DELETE', `/api/course-lessons/${l1.id}`],
      ] as [string, string, unknown?][]) {
        expect((await who(m, p, b)).status, `${m} ${p}`).toBe(403)
      }
    }
  })

  it("cache un cours à un membre non inscrit, ou s'il n'est pas publié", async () => {
    const { c, l1, l2 } = await seed()
    expect((await marc('GET', '/api/member/courses')).body.data).toEqual([])
    expect((await marc('GET', `/api/member/courses/${c.id}`)).status).toBe(404)
    expect((await marc('POST', `/api/member/lessons/${l1.id}/complete`)).status).toBe(404)
    expect((await marc('POST', `/api/member/lessons/${l2.id}/quiz`, { answers: [1, 0] })).status).toBe(404)
    expect((await marc('POST', `/api/member/courses/${c.id}/enroll`)).status).toBe(404)
    await pasteur('PUT', `/api/courses/${c.id}`, { published: false })
    expect((await anne('GET', `/api/member/courses/${c.id}`)).status).toBe(404)
  })
})

describe('parcours apprenant', () => {
  it("ne révèle les bonnes réponses qu'après la réussite", async () => {
    const { c, l2 } = await seed()
    const course = await anne('GET', `/api/member/courses/${c.id}`)
    expect(course.body.lessons[1].quiz).toEqual([{ question: 'Q1', choices: ['a', 'b'] }, { question: 'Q2', choices: ['a', 'b', 'c'] }])
    expect(JSON.stringify(course.body)).not.toContain('parce que b')
    const ko = await anne('POST', `/api/member/lessons/${l2.id}/quiz`, { answers: [1, 1] })
    expect(ko.body).toEqual({ score: 50, correct: 1, total: 2, passed: false, pass_score: 100, results: [{ ok: true }, { ok: false }] })
    const ok = await anne('POST', `/api/member/lessons/${l2.id}/quiz`, { answers: [1, 0] })
    expect(ok.body.passed).toBe(true)
    expect(ok.body.results[0]).toEqual({ ok: true, answer: 1, explanation: 'parce que b' })
  })

  it('garde la validation et le meilleur score après un nouvel échec', async () => {
    const { c, l1, l2 } = await seed()
    await anne('POST', `/api/member/lessons/${l1.id}/complete`)
    await anne('POST', `/api/member/lessons/${l2.id}/quiz`, { answers: [1, 0] })
    await anne('POST', `/api/member/lessons/${l2.id}/quiz`, { answers: [0, 1] })
    const { learners } = (await pasteur('GET', `/api/courses/${c.id}/learners`)).body
    expect(learners).toHaveLength(1)
    expect(learners[0].progress.find((p: any) => p.lesson_id === l2.id)).toMatchObject({ attempts: 2, best_score: 100, completed_at: expect.any(String) })
    expect((await pasteur('GET', '/api/courses')).body.data[0]).toMatchObject({ lesson_count: 2, learner_count: 1, finished_count: 1 })
    expect((await anne('GET', '/api/member/courses')).body.data[0]).toMatchObject({ enrolled: true, done_count: 2, lesson_count: 2 })
  })

  it('une leçon avec quiz ne se valide pas sans le réussir', async () => {
    const { l2 } = await seed()
    expect((await anne('POST', `/api/member/lessons/${l2.id}/complete`)).status).toBe(400)
    expect((await anne('POST', `/api/member/lessons/${l2.id}/quiz`, { answers: [1] })).status).toBe(400)
    expect((await anne('POST', `/api/member/lessons/${l2.id}/quiz`, {})).status).toBe(400)
  })

  it("permet l'inscription libre quand le cours l'autorise", async () => {
    const { c } = await seed({ self_enroll: true })
    expect((await marc('GET', '/api/member/courses')).body.data[0].enrolled).toBe(false)
    expect((await marc('POST', `/api/member/courses/${c.id}/enroll`)).status).toBe(201)
    expect((await marc('GET', `/api/member/courses/${c.id}`)).status).toBe(200)
  })
})

describe('gestion', () => {
  it("donne la vue d'ensemble des apprenants, sans les brouillons", async () => {
    const { c, l1 } = await seed()
    await anne('POST', `/api/member/lessons/${l1.id}/complete`)
    const draft = (await pasteur('POST', '/api/courses', { title: 'Brouillon' })).body
    await pasteur('POST', `/api/courses/${draft.id}/learners`, { member_ids: [2] })
    const { data } = (await pasteur('GET', '/api/course-learners')).body
    expect(data).toHaveLength(1)
    expect(data[0]).toMatchObject({ member_id: 2, course_id: c.id, course_title: 'École du disciple', lesson_count: 2, done_count: 1 })
    expect((await anne('GET', '/api/course-learners')).status).toBe(403)
  })

  it('inscrit un groupe entier sans doublon et ignore un membre inconnu', async () => {
    const { c } = await seed()
    expect((await pasteur('POST', `/api/courses/${c.id}/learners`, { target_type: 'house_group', house_group_id: 7 })).body.added).toBe(1)
    expect((await pasteur('POST', `/api/courses/${c.id}/learners`, { member_ids: [2, 999] })).body.added).toBe(0)
  })

  it('désinscrire puis réinscrire retrouve la progression', async () => {
    const { c, l1 } = await seed()
    await anne('POST', `/api/member/lessons/${l1.id}/complete`)
    expect((await pasteur('DELETE', `/api/courses/${c.id}/learners/2`)).status).toBe(200)
    expect((await anne('GET', `/api/member/courses/${c.id}`)).status).toBe(404)
    await pasteur('POST', `/api/courses/${c.id}/learners`, { member_ids: [2] })
    expect((await anne('GET', '/api/member/courses')).body.data[0].done_count).toBe(1)
  })

  it('réordonne, et refuse une liste incomplète', async () => {
    const { c, l1, l2 } = await seed()
    expect((await pasteur('PUT', `/api/courses/${c.id}/lesson-order`, { lesson_ids: [l2.id, l1.id] })).status).toBe(200)
    expect((await pasteur('GET', `/api/courses/${c.id}`)).body.lessons.map((l: any) => l.id)).toEqual([l2.id, l1.id])
    expect((await pasteur('PUT', `/api/courses/${c.id}/lesson-order`, { lesson_ids: [l1.id] })).status).toBe(400)
  })

  it.each([
    [{ title: '' }], [{ title: 'x', video_url: 'javascript:alert(1)' }],
    [{ title: 'x', quiz: [{ question: '', choices: ['a', 'b'], answer: 0 }] }],
    [{ title: 'x', quiz: [{ question: 'q', choices: ['a'], answer: 0 }] }],
    [{ title: 'x', quiz: [{ question: 'q', choices: ['a', 'b'], answer: 2 }] }],
    [{ title: 'x', pass_score: 0 }],
  ])('refuse la leçon invalide %j', async (lesson) => {
    const { c } = await seed()
    expect((await pasteur('POST', `/api/courses/${c.id}/lessons`, lesson)).status).toBe(400)
  })

  it('supprime le cours avec tout ce qui en dépend', async () => {
    const { c, l1 } = await seed()
    await anne('POST', `/api/member/lessons/${l1.id}/complete`)
    expect((await pasteur('DELETE', `/api/courses/${c.id}`)).status).toBe(200)
    for (const t of ['courses', 'course_lessons', 'course_enrollments', 'lesson_progress'])
      expect(((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first()) as any).n, t).toBe(0)
  })
})

describe('questions', () => {
  it("va de l'apprenant au pasteur, et la réponse revient comme non lue", async () => {
    const { l1 } = await seed()
    const mine = `/api/member/lessons/${l1.id}/messages`
    expect((await anne('POST', mine, { body: '  Faut-il tout lire ?  ' })).status).toBe(201)

    const before = (await pasteur('GET', '/api/course-messages')).body
    expect(before.waiting).toBe(1)
    expect(before.data[0]).toMatchObject({ first_name: 'Anne', lesson_title: 'L1', waiting: true, messages: [{ body: 'Faut-il tout lire ?', from_learner: true }] })
    expect((await anne('GET', '/api/member/course-replies')).body.data).toEqual([])

    expect((await pasteur('POST', `/api/course-lessons/${l1.id}/messages`, { member_id: 2, body: 'Commence par le chapitre 2.' })).status).toBe(201)
    expect((await pasteur('GET', '/api/course-messages')).body.waiting).toBe(0)
    expect((await anne('GET', '/api/member/course-replies')).body.data).toMatchObject([{ lesson_id: l1.id }])

    expect((await anne('GET', mine)).body.data).toMatchObject([{ mine: true }, { mine: false, author: 'Paul', body: 'Commence par le chapitre 2.' }])
    expect((await anne('GET', '/api/member/course-replies')).body.data).toEqual([])
  })

  it("ne montre jamais le fil d'un autre apprenant", async () => {
    const { c, l1 } = await seed()
    await pasteur('POST', `/api/courses/${c.id}/learners`, { member_ids: [3] })
    await anne('POST', `/api/member/lessons/${l1.id}/messages`, { body: 'Question personnelle' })
    expect((await marc('GET', `/api/member/lessons/${l1.id}/messages`)).body.data).toEqual([])
    expect((await marc('GET', '/api/course-messages')).status).toBe(403)
    expect((await marc('POST', `/api/course-lessons/${l1.id}/messages`, { member_id: 2, body: 'x' })).status).toBe(403)
  })

  it('refuse un non-inscrit, un message vide ou trop long, et une réponse sans question', async () => {
    const { l1 } = await seed()
    const mine = `/api/member/lessons/${l1.id}/messages`
    expect((await marc('POST', mine, { body: 'Bonjour' })).status).toBe(404)
    expect((await marc('GET', mine)).status).toBe(404)
    for (const body of ['   ', 'a'.repeat(2001), 12]) expect((await anne('POST', mine, { body })).status).toBe(400)
    expect((await pasteur('POST', `/api/course-lessons/${l1.id}/messages`, { member_id: 2, body: 'Bonjour' })).status).toBe(404)
  })

  it('disparaît avec la leçon', async () => {
    const { l1 } = await seed()
    await anne('POST', `/api/member/lessons/${l1.id}/messages`, { body: 'Bonjour' })
    expect((await pasteur('DELETE', `/api/course-lessons/${l1.id}`)).status).toBe(200)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM lesson_messages').first() as any).n).toBe(0)
  })

  it("suit l'export et l'effacement des données personnelles", async () => {
    for (const col of ['phone', 'birth_date', 'notes', 'pco_id', 'pco_updated_at', 'consent_data_sharing', 'consent_photo', 'consent_communication', 'gdpr_erased_at', 'gdpr_data_exported_at'])
      await env.DB.prepare(`ALTER TABLE members ADD COLUMN ${col}`).run()
    for (const sql of [
      "INSERT INTO members (id, first_name, email, role) VALUES (5, 'Ada', 'admin@t.fr', 'admin')",
      'ALTER TABLE team_members ADD COLUMN position', 'CREATE TABLE teams (id, name)',
      'CREATE TABLE attendances (member_id, plan_id, status, created_at)', 'CREATE TABLE communication_preferences (member_id)',
      'CREATE TABLE plans (id, date, time, service_type_id)', 'CREATE TABLE service_types (id, name)', 'CREATE TABLE scheduled_people (plan_id, member_id, status)',
    ]) await env.DB.prepare(sql).run()
    const { l1 } = await seed()
    await anne('POST', `/api/member/lessons/${l1.id}/messages`, { body: 'Question personnelle' })
    expect((await anne('GET', '/api/members/2/gdpr-export')).body.lesson_messages).toMatchObject([{ lesson: 'L1', body: 'Question personnelle' }])
    expect((await as('admin@t.fr')('POST', '/api/members/2/gdpr-erase')).status).toBe(200)
    expect((await pasteur('GET', '/api/course-messages')).body.data).toEqual([])
  })
})
