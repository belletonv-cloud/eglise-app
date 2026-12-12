import { API, api, expect, test, type Page } from './fixtures'
import { nextWeekday } from './demo-data.mjs'

// Le site public lit ses événements dans la même base : l'app doit montrer les mêmes dates,
// et seuls les responsables voient le guide de l'administration du site.

async function openMenu(page: Page) {
  const persona = page.getByRole('button', { name: /Comptes de test/ })
  const shown = await expect(persona).toBeInViewport({ timeout: 1500 }).then(() => true, () => false)
  if (!shown) await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
}
async function become(page: Page, label: string) {
  await openMenu(page)
  await page.getByRole('button', { name: /Comptes de test/ }).click()
  await page.getByRole('button', { name: new RegExp(`^${label} `) }).click()
}
// Libellé de date tel que l'app l'écrit (« dim. 13 déc. »).
const label = (page: Page, iso: string) =>
  page.evaluate((d) => new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }), iso)

test("les événements de l'app sont ceux de l'agenda du site", async ({ as }) => {
  const page = await as('admin', '/events')
  const recurring = page.locator('div', { has: page.getByRole('heading', { name: /Événements récurrents/ }) }).last()
  await expect(recurring.getByRole('heading', { name: 'Culte du dimanche' }).first()).toBeVisible()

  // Le prochain culte est annulé : absent de la liste, signalé plus bas.
  const cancelled = nextWeekday(0, 1)
  const following = new Date(cancelled + 'T00:00:00')
  following.setDate(following.getDate() + 7)
  const followingIso = `${following.getFullYear()}-${String(following.getMonth() + 1).padStart(2, '0')}-${String(following.getDate()).padStart(2, '0')}`
  await expect(recurring).not.toContainText(await label(page, cancelled))
  await expect(recurring).toContainText(await label(page, followingIso))
  // Répétition comprise comme sur le site.
  await expect(recurring).toContainText('le dernier vendredi du mois')
  await expect(recurring).toContainText('un jeudi sur quatre')

  const oneTime = page.locator('div', { has: page.getByRole('heading', { name: 'Événements ponctuels' }) }).last()
  // Fiche la plus récente : l'app ne lisait que les 25 plus anciennes.
  await expect(oneTime).toContainText('Lancement École du Disciple')
  await expect(oneTime).toContainText('Fête de Noël')
  await expect(oneTime).not.toContainText('Repas solidaire')
  await expect(oneTime).not.toContainText('Réunion passée')

  const hidden = page.getByRole('region', { name: 'Pas affiché sur le site' })
  await expect(hidden).toContainText('Rythme inconnu — répétition « yearly » inconnue du site')
  await expect(hidden).not.toContainText('Autel de Louange')
  await expect(hidden).toContainText('Concert annulé — événement annulé')
  await expect(hidden).toContainText(`Culte du dimanche — date du ${await label(page, cancelled)} annulée`)

  // L'agenda de l'association : ses événements et ceux publiés sur les deux sites.
  await page.getByRole('button', { name: 'Site Bras Ouverts' }).click()
  await expect(oneTime).toContainText('Repas solidaire')
  await expect(oneTime).toContainText('Fête de Noël')
  await expect(oneTime).not.toContainText('Lancement École du Disciple')
  await expect(page.getByRole('heading', { name: 'Culte du dimanche' })).toHaveCount(0)
})

test('seuls les responsables voient le guide du site, et seuls les éditeurs modifient les dates', async ({ as }) => {
  const page = await as('admin', '/events')
  await expect(page.getByRole('heading', { name: 'Culte du dimanche' }).first()).toBeVisible()
  const roles: [string, boolean, boolean][] = [
    // [compte de test, voit « Site public », peut annuler une date]
    ['Admin', true, true],
    ['Éditeur', true, true],
    ['Planificateur', true, false],
    ['Membre', false, false],
    ['Invité', false, false],
  ]
  for (const [persona, guide, edit] of roles) {
    await become(page, persona)
    await openMenu(page)
    await expect(page.getByRole('link', { name: /Site public/ }), persona).toHaveCount(guide ? 1 : 0)
    await expect(page.getByRole('button', { name: /^Annuler ou décaler : Culte du dimanche/ }).first(), persona).toBeVisible({ visible: edit })
  }
})

test('le guide mène aux bons écrans du site', async ({ as }) => {
  const page = await as('pasteur', '/site-public')
  await expect(page.getByRole('heading', { name: 'Le site public', level: 1 })).toBeVisible()
  const admin = 'https://www.cieuxouverts.bzh/admin?redirect='
  await expect(page.getByRole('link', { name: /Se connecter à l'administration du site/ })).toHaveAttribute('href', admin + encodeURIComponent('/?admin=true'))
  await expect(page.getByRole('link', { name: /^Agenda/ })).toHaveAttribute('href', admin + encodeURIComponent('/agenda?admin=true'))
  await expect(page.getByRole('link', { name: /^Prédications/ })).toHaveAttribute('href', admin + encodeURIComponent('/messages?admin=true'))
  for (const link of await page.locator('a[target=_blank]').all()) await expect(link).toHaveAttribute('rel', /noopener/)
  await page.getByRole('link', { name: "Événements dans l'app" }).click()
  await expect(page).toHaveURL(/\/events/)
})

test("l'API refuse aux autres rôles d'annuler une date, et l'agenda reste public", async ({ request }) => {
  const list = await request.get(`${API}/api/church-events?include_exceptions=1&size=100`)
  expect(list.status()).toBe(200)
  const culte = (await list.json()).find((e: any) => e.title === 'Culte du dimanche')
  const data = { type: 'cancelled', exception_date: '2099-01-04' }
  for (const who of ['member', 'pasteur'])
    expect((await request.post(`${API}/api/church-events/${culte.id}/exceptions`, { ...api(who), data })).status(), who).toBe(403)
  expect((await request.put(`${API}/api/church-events/${culte.id}`, { ...api('member'), data: { title: 'x' } })).status()).toBe(403)
  const ok = await request.post(`${API}/api/church-events/${culte.id}/exceptions`, { ...api('admin'), data })
  expect(ok.ok()).toBe(true)
  const { id } = await ok.json()
  if (id) await request.delete(`${API}/api/church-events/${culte.id}/exceptions/${id}`, api('admin'))
})
