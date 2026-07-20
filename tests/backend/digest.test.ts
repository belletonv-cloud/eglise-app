import { describe, it, expect } from 'vitest'
import { formatDigestHtml } from '../../src/digest.js'

// formatDigestHtml est pure : rows → HTML français groupé par ressource.

const row = (over: Record<string, unknown> = {}) => ({
  id: 1,
  resource_id: 10,
  resource_title: 'Notes du sermon',
  first_name: 'Alice',
  last_name: 'Martin',
  access_count: 1,
  consulted_count: 1,
  recipient_count: 7,
  first_accessed_at: '2026-07-19 10:00:00',
  ...over,
})

describe('formatDigestHtml', () => {
  it('groupe les consultations par ressource avec le compteur X/Y', () => {
    const html = formatDigestHtml([
      row({ id: 1, first_name: 'Alice', last_name: 'Martin', consulted_count: 3 }),
      row({ id: 2, first_name: 'Bob', last_name: 'Durand', consulted_count: 3 }),
      row({ id: 3, resource_id: 20, resource_title: 'Étude biblique', first_name: 'Chloé', last_name: 'Petit', recipient_count: 2, consulted_count: 1 }),
    ])
    expect(html).toContain('« Notes du sermon »')
    expect(html).toContain('consulté par 3/7')
    expect(html).toContain('Alice Martin')
    expect(html).toContain('Bob Durand')
    expect(html).toContain('« Étude biblique »')
    expect(html).toContain('consulté par 1/2')
    // Une seule section <li> par ressource
    expect(html.match(/<li>/g)?.length).toBe(2)
  })

  it("affiche le multiplicateur quand un membre a consulté plusieurs fois", () => {
    const html = formatDigestHtml([row({ access_count: 4 })])
    expect(html).toContain('Alice Martin (4×)')
  })

  it("pas de multiplicateur pour une consultation unique", () => {
    const html = formatDigestHtml([row({ access_count: 1 })])
    expect(html).toContain('Alice Martin')
    expect(html).not.toContain('(1×)')
  })
})

// Prédicat de sélection du digest (miroir de la clause WHERE de
// selectUndigestedAccesses) : consulté ET jamais digéré.
function isUndigested(r: { first_accessed_at: string | null; digested_at: string | null }) {
  return r.first_accessed_at !== null && r.digested_at === null
}

describe('sélection des accès à digérer', () => {
  it('inclut les consultations jamais digérées', () => {
    expect(isUndigested({ first_accessed_at: '2026-07-19', digested_at: null })).toBe(true)
  })
  it('exclut les destinataires qui n\'ont jamais consulté', () => {
    expect(isUndigested({ first_accessed_at: null, digested_at: null })).toBe(false)
  })
  it('exclut les consultations déjà digérées (idempotence)', () => {
    expect(isUndigested({ first_accessed_at: '2026-07-19', digested_at: '2026-07-20' })).toBe(false)
  })
})
