import { API, api, expect, test, type Page } from './fixtures'

// En démo, l'app se croit toujours admin : on choisit un rôle avec le sélecteur de comptes de test.
// Sur téléphone, le menu (et le sélecteur) est replié derrière un bouton.
async function openMenu(page: Page) {
  const persona = page.getByRole('button', { name: /Comptes de test/ })
  // Le menu glisse en s'ouvrant : on laisse à l'animation le temps de finir.
  const shown = await expect(persona).toBeInViewport({ timeout: 1500 }).then(() => true, () => false)
  if (!shown) await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
}
async function become(page: Page, label: string) {
  await openMenu(page)
  await page.getByRole('button', { name: /Comptes de test/ }).click()
  await page.getByRole('button', { name: new RegExp(`^${label} `) }).click()
}
const go = (page: Page, path: string) =>
  page.evaluate((p) => (document.querySelector('#app') as any).__vue_app__.config.globalProperties.$router.push(p), path)

test.afterEach(async ({ request }) => {
  await request.put(`${API}/api/page-visibility`, { ...api('admin'), data: { pages: {} } })
})

test("l'admin réserve des pages, et chacun ne voit que les siennes", async ({ as }) => {
  const page = await as('admin', '/admin/pages')
  await page.getByLabel('Chants').selectOption({ label: 'Administrateurs seulement' })
  await page.getByLabel('Mes cours').selectOption({ label: 'Responsables seulement' })
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('Choix enregistré')).toBeVisible()

  const menu = page.getByRole('navigation').first()
  await openMenu(page)
  // L'admin voit toujours tout.
  await expect(menu.getByRole('link', { name: /Chants/ })).toBeVisible()

  await become(page, 'Membre')
  await expect(menu.getByRole('link', { name: /Annuaire/ })).toBeVisible()
  await expect(menu.getByRole('link', { name: /Chants/ })).toHaveCount(0)
  await expect(menu.getByRole('link', { name: /Mes cours/ })).toHaveCount(0)
  // Une section dont toutes les pages sont masquées disparaît avec elles.
  await expect(menu.getByText('Formation', { exact: true })).toHaveCount(0)
  // Un favori vers une page masquée ramène à l'accueil, une sous-page aussi.
  for (const path of ['/songs', '/formation/1']) {
    await go(page, path)
    await expect(page).toHaveURL(/\/\?|\/$/)
    await expect(page.getByText("Cette page n'est pas disponible pour ton rôle.").first()).toBeVisible()
  }

  await become(page, 'Planificateur')
  await expect(menu.getByRole('link', { name: /Mes cours/ })).toBeVisible()
  await expect(menu.getByRole('link', { name: /Chants/ })).toHaveCount(0)
})

test("le réglage n'est modifiable que par un admin", async ({ as, request }) => {
  for (const who of ['sarah', 'pasteur'])
    expect((await request.put(`${API}/api/page-visibility`, { ...api(who), data: { pages: { '/songs': 'admins' } } })).status()).toBe(403)
  const page = await as('admin', '/admin/pages')
  await become(page, 'Membre')
  await expect(page.getByText('réservée aux administrateurs')).toBeVisible()
})

test('« Tout afficher » remet chaque page à tout le monde', async ({ as, request }) => {
  await request.put(`${API}/api/page-visibility`, { ...api('admin'), data: { pages: { '/songs': 'admins', '/events': 'leaders' } } })
  const page = await as('admin', '/admin/pages')
  await expect(page.getByLabel('Événements')).toHaveValue('leaders')
  await page.getByRole('button', { name: 'Tout afficher' }).click()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('Choix enregistré')).toBeVisible()
  expect((await (await request.get(`${API}/api/page-visibility`, api('sarah'))).json()).data).toEqual({})
})
