import { readFileSync } from 'node:fs'
import { API, api, expect, test } from './fixtures'
import { routes0, routes2, routes3 } from '../../src/routes/index.js'

// Robustesse : aucune panne de l'API ne doit casser un écran, et aucune donnée
// absurde envoyée à l'API ne doit la faire planter (erreur 500).
// Joué sur ordinateur seulement : les deux autres appareils n'apportent rien ici.
test.skip(({ isMobile }) => isMobile, 'ordinateur seulement')
test.setTimeout(600_000)

const pages = [...readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8').matchAll(/path: "([^"]+)"/g)]
  .map((m) => m[1]!.replace(/\(\\\\d\+\)/g, '').replace(/:\w+\??/g, '1'))
  .filter((p) => !/login|\(|\*|public|invitation/.test(p))

const failures = {
  'erreur serveur': { status: 500, contentType: 'application/json', body: '{"error":"panne"}' },
  'réponse illisible': { status: 200, contentType: 'text/html', body: '<html>maintenance</html>' },
  'données inattendues': { status: 200, contentType: 'application/json', body: '{"data":"pas une liste","id":null}' },
} as const

for (const [name, response] of Object.entries(failures)) {
  test(`chaque écran résiste à : ${name}`, async ({ as }) => {
    const page = await as('admin', '/')
    // En démo, une requête échouée est remplacée par des données fictives : on
    // retire ce filet pour voir le vrai comportement de chaque écran.
    let patched = false
    await page.context().route(/src\/utils\/api\.ts/, async (r) => {
      const original = await r.fetch()
      const code = await original.text()
      patched = code.includes('if (isDemoMode) return demoResult(prop, args);')
      await r.fulfill({ response: original, body: code.replace('if (isDemoMode) return demoResult(prop, args);', '') })
    })
    await page.context().route(`${API}/**`, (r) =>
      r.fulfill({ ...response, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }))
    const problems: string[] = []
    let current = ''
    page.on('pageerror', (e) => problems.push(`${current} : ${e.message.slice(0, 150)}`))
    page.on('console', (m) => { if (/Error captured|Unhandled error/.test(m.text())) problems.push(`${current} : ${m.text().slice(0, 150)}`) })

    for (const path of pages) {
      current = path
      await page.goto(`${path}?demo=1`)
      await page.waitForLoadState('networkidle').catch(() => {})
      // Le menu reste là : l'app n'est pas tombée.
      if (!(await page.getByText('Tableau de bord').first().isVisible())) problems.push(`${path} : menu absent`)
    }
    expect(patched, 'le filet des données fictives a changé de forme').toBe(true)
    expect(problems).toEqual([])
  })
}

test('aucune route ne plante sur des données absurdes', async ({ request }) => {
  const routes = [...routes0, ...routes2, ...routes3] as { method: string; pattern: RegExp }[]
  const ids = ['999999', 'abc', '-1', '1.5', "1'%20OR%201=1"]
  const bodies: (string | undefined)[] = [undefined, 'pas du json', '[]', 'null', '{}', JSON.stringify({ id: 'x', name: 'a'.repeat(20000), date: 'hier', ids: 'tous' })]
  const problems: string[] = []
  for (const r of routes) {
    const template = r.pattern.source.replace(/^\^/, '').replace(/\$$/, '').replaceAll('\\/', '/')
    // Pas d'envoi d'e-mails ni d'appels à Planning Center depuis les tests.
    if (/email|pco|send|sync|notify|fcm|reminder|webhooks\/.*test|backups/.test(template)) continue
    // Tables de l'agenda créées par le dépôt du site, absentes de la base locale.
    if (/church-events|member\/events/.test(template)) continue
    for (const id of template.includes('([^/]+)') ? ids : ['']) {
      const url = API + template.replaceAll('([^/]+)', id)
      for (const body of r.method === 'GET' || r.method === 'DELETE' ? [undefined] : bodies) {
        const res = await request.fetch(url, { method: r.method, data: body, headers: { ...api('admin').headers, 'content-type': 'application/json' } })
        if (res.status() >= 500) problems.push(`${r.method} ${url.slice(API.length)} ${body?.slice(0, 20) ?? ''} → ${res.status()} ${(await res.text()).slice(0, 80)}`)
      }
    }
  }
  expect(problems).toEqual([])
})
