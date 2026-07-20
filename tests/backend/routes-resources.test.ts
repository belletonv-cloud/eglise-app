import { describe, it, expect } from 'vitest'
import { resolveRecipients } from '../../src/routes/resources.js'

// Fake env.DB minimal : prepare(sql).bind(...).all() renvoie des lignes cannées
// selon la table interrogée dans le SQL.
function fakeEnv(data: { teamMembers?: number[]; groupMembers?: number[]; allMembers?: number[] }) {
  return {
    DB: {
      prepare(sql: string) {
        const rows = sql.includes('team_members')
          ? (data.teamMembers || []).map((id) => ({ member_id: id }))
          : sql.includes('group_members')
            ? (data.groupMembers || []).map((id) => ({ member_id: id }))
            : (data.allMembers || []).map((id) => ({ id }))
        const stmt = {
          bind: () => stmt,
          all: async () => ({ results: rows }),
        }
        return stmt
      },
    },
  }
}

describe('resolveRecipients — matrice de ciblage', () => {
  it('team : résout via team_members et exige team_id', async () => {
    const env = fakeEnv({ teamMembers: [1, 2, 3] })
    const res = await resolveRecipients(env, { target_type: 'team', team_id: 5 })
    expect(res.ids).toEqual([1, 2, 3])
    expect(res.targetId).toBe(5)

    const err = await resolveRecipients(env, { target_type: 'team' })
    expect(err.error).toMatch(/team_id/)
  })

  it('house_group : résout via group_members et exige house_group_id', async () => {
    const env = fakeEnv({ groupMembers: [7, 8] })
    const res = await resolveRecipients(env, { target_type: 'house_group', house_group_id: 2 })
    expect(res.ids).toEqual([7, 8])
    expect(res.targetId).toBe(2)

    const err = await resolveRecipients(env, { target_type: 'house_group' })
    expect(err.error).toMatch(/house_group_id/)
  })

  it('all : résout les membres réels (le SQL filtre membership_type + email)', async () => {
    const env = fakeEnv({ allMembers: [1, 4, 9] })
    const res = await resolveRecipients(env, { target_type: 'all' })
    expect(res.ids).toEqual([1, 4, 9])
    expect(res.targetId).toBeNull()
  })

  it('members : liste explicite, filtre les ids invalides', async () => {
    const env = fakeEnv({})
    const res = await resolveRecipients(env, {
      target_type: 'members',
      member_ids: [3, -1, 0, 'x' as unknown as number, 5, 2.5],
    })
    expect(res.ids).toEqual([3, 5])
  })

  it('members : erreur si liste vide ou absente', async () => {
    const env = fakeEnv({})
    expect((await resolveRecipients(env, { target_type: 'members' })).error).toMatch(/member_ids/)
    expect((await resolveRecipients(env, { target_type: 'members', member_ids: [] })).error).toMatch(/member_ids/)
  })

  it("défaut : sans target_type c'est le ciblage members", async () => {
    const env = fakeEnv({})
    const res = await resolveRecipients(env, { member_ids: [11] })
    expect(res.ids).toEqual([11])
  })
})

// Prédicat d'expiration (miroir de la clause SQL
// `expires_at IS NULL OR expires_at >= date('now')` et du contrôle 410 du POST access)
function isExpired(expiresAt: string | null, today: string) {
  return expiresAt !== null && expiresAt < today
}

describe('expiration des ressources', () => {
  it('NULL = jamais expirée', () => {
    expect(isExpired(null, '2026-07-20')).toBe(false)
  })
  it("valide le jour même de l'expiration", () => {
    expect(isExpired('2026-07-20', '2026-07-20')).toBe(false)
  })
  it('expirée la veille', () => {
    expect(isExpired('2026-07-19', '2026-07-20')).toBe(true)
  })
})

// Math du tracking (miroir de l'UPDATE du POST /api/member/resources/:id/access) :
// first_accessed_at = COALESCE(first, now), last = now, count += 1
function applyAccess(rec: { first_accessed_at: string | null; last_accessed_at: string | null; access_count: number }, now: string) {
  return {
    first_accessed_at: rec.first_accessed_at ?? now,
    last_accessed_at: now,
    access_count: rec.access_count + 1,
  }
}

describe('tracking de consultation', () => {
  it('première consultation : fixe first + last + compteur 1', () => {
    const r = applyAccess({ first_accessed_at: null, last_accessed_at: null, access_count: 0 }, 'T1')
    expect(r).toEqual({ first_accessed_at: 'T1', last_accessed_at: 'T1', access_count: 1 })
  })
  it('consultations suivantes : first inchangé, last avance, compteur incrémente', () => {
    let r = applyAccess({ first_accessed_at: null, last_accessed_at: null, access_count: 0 }, 'T1')
    r = applyAccess(r, 'T2')
    r = applyAccess(r, 'T3')
    expect(r.first_accessed_at).toBe('T1')
    expect(r.last_accessed_at).toBe('T3')
    expect(r.access_count).toBe(3)
  })
})
