import { expect, test } from '@playwright/test'

// Remplace la connexion Firebase : l'app apprend qui est connecté après `delay` ms.
async function signedInAfter(page: import('@playwright/test').Page, delay: number) {
  await page.route(/belletonv\.workers\.dev/, (r) => r.abort())
  await page.route('http://localhost:8787/**', (r) =>
    r.continue({ headers: { ...r.request().headers(), 'x-demo-email': 'pasteur@demo.church' } }))
  await page.route(/\/src\/firebase\.ts/, (r) => r.fulfill({
    contentType: 'application/javascript',
    body: `const u = { uid: 'x', email: 'pasteur@demo.church', emailVerified: true, getIdToken: async () => '' }
      export const app = {}, googleProvider = {}, firebaseReady = false
      export const auth = { onAuthStateChanged: (cb) => { if (${delay} > 1000) cb(null); setTimeout(() => cb(u), ${delay}) } }
      `,
  }))
}

test('un lien direct ouvre la bonne page quand on est déjà connecté', async ({ page }) => {
  await signedInAfter(page, 300)
  await page.goto('/formation/gestion/apprenants')
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/formation\/gestion\/apprenants$/)
})

test('après la connexion, on arrive sur la page demandée', async ({ page }) => {
  await signedInAfter(page, 1500)
  await page.goto('/formation/gestion/apprenants')
  await expect(page).toHaveURL(/\/login/)
  await expect(page).toHaveURL(/\/formation\/gestion\/apprenants$/)
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/formation\/gestion\/apprenants$/)
})

test('une personne connectée qui ouvre /login arrive au tableau de bord', async ({ page }) => {
  await signedInAfter(page, 0)
  await page.goto('/login')
  await expect(page).toHaveURL(/:5173\/$/)
})
