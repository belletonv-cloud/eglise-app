import { describe, it, expect } from 'vitest'

// Machine à états des demandes de participation (miroir des règles des
// handlers src/routes/participationRequests.js et src/routes/member.js) :
// - kind='admin_request' : le MEMBRE destinataire répond (accepted/declined),
//   l'admin ne peut qu'annuler (cancelled).
// - kind='candidacy' : l'ADMIN décide (accepted/declined), pas d'annulation.
// - Aucune transition depuis un statut non-pending.

type Kind = 'admin_request' | 'candidacy'
type Status = 'pending' | 'accepted' | 'declined' | 'cancelled'

interface Req {
  kind: Kind
  status: Status
  member_id: number
}

function canMemberRespond(req: Req, memberId: number, newStatus: Status): boolean {
  if (req.member_id !== memberId) return false
  if (req.kind !== 'admin_request') return false
  if (req.status !== 'pending') return false
  return newStatus === 'accepted' || newStatus === 'declined'
}

function canAdminDecide(req: Req, newStatus: Status): boolean {
  if (req.status !== 'pending') return false
  if (req.kind === 'admin_request') return newStatus === 'cancelled'
  return newStatus === 'accepted' || newStatus === 'declined'
}

const pendingRequest: Req = { kind: 'admin_request', status: 'pending', member_id: 42 }
const pendingCandidacy: Req = { kind: 'candidacy', status: 'pending', member_id: 42 }

describe('réponse du membre (admin_request)', () => {
  it('le destinataire pending peut accepter ou refuser', () => {
    expect(canMemberRespond(pendingRequest, 42, 'accepted')).toBe(true)
    expect(canMemberRespond(pendingRequest, 42, 'declined')).toBe(true)
  })
  it("un autre membre ne peut pas répondre", () => {
    expect(canMemberRespond(pendingRequest, 99, 'accepted')).toBe(false)
  })
  it('pas de double réponse (statut non-pending)', () => {
    expect(canMemberRespond({ ...pendingRequest, status: 'accepted' }, 42, 'declined')).toBe(false)
    expect(canMemberRespond({ ...pendingRequest, status: 'declined' }, 42, 'accepted')).toBe(false)
    expect(canMemberRespond({ ...pendingRequest, status: 'cancelled' }, 42, 'accepted')).toBe(false)
  })
  it('le membre ne répond pas à sa propre candidature', () => {
    expect(canMemberRespond(pendingCandidacy, 42, 'accepted')).toBe(false)
  })
  it("le membre ne peut pas annuler une demande reçue", () => {
    expect(canMemberRespond(pendingRequest, 42, 'cancelled')).toBe(false)
  })
})

describe("décision de l'admin", () => {
  it('accepte ou refuse une candidature pending', () => {
    expect(canAdminDecide(pendingCandidacy, 'accepted')).toBe(true)
    expect(canAdminDecide(pendingCandidacy, 'declined')).toBe(true)
  })
  it("n'annule pas une candidature (elle s'accepte ou se refuse)", () => {
    expect(canAdminDecide(pendingCandidacy, 'cancelled')).toBe(false)
  })
  it("peut seulement annuler ses propres demandes (la réponse appartient au membre)", () => {
    expect(canAdminDecide(pendingRequest, 'cancelled')).toBe(true)
    expect(canAdminDecide(pendingRequest, 'accepted')).toBe(false)
    expect(canAdminDecide(pendingRequest, 'declined')).toBe(false)
  })
  it('aucune transition depuis un statut final', () => {
    expect(canAdminDecide({ ...pendingCandidacy, status: 'accepted' }, 'declined')).toBe(false)
    expect(canAdminDecide({ ...pendingRequest, status: 'cancelled' }, 'cancelled')).toBe(false)
  })
})

// Dédup des candidatures : refus si une candidature pending existe déjà
// pour la même position_key (miroir de POST /api/member/candidacies).
function isDuplicateCandidacy(
  existing: Array<{ kind: Kind; status: Status; position_key: string; member_id: number }>,
  memberId: number,
  positionKey: string,
) {
  return existing.some(
    (r) => r.member_id === memberId && r.kind === 'candidacy' && r.position_key === positionKey && r.status === 'pending',
  )
}

describe('dédup des candidatures', () => {
  const base = { kind: 'candidacy' as Kind, member_id: 42, position_key: 'chant' }
  it('refuse un doublon pending sur le même poste', () => {
    expect(isDuplicateCandidacy([{ ...base, status: 'pending' }], 42, 'chant')).toBe(true)
  })
  it('autorise une nouvelle candidature après un refus', () => {
    expect(isDuplicateCandidacy([{ ...base, status: 'declined' }], 42, 'chant')).toBe(false)
  })
  it('autorise un autre poste ou un autre membre', () => {
    expect(isDuplicateCandidacy([{ ...base, status: 'pending' }], 42, 'batterie')).toBe(false)
    expect(isDuplicateCandidacy([{ ...base, status: 'pending' }], 7, 'chant')).toBe(false)
  })
})
