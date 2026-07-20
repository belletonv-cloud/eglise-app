import { test, expect } from '@playwright/test'

/**
 * Structure de la navigation admin pilotée par config (src/config/navigation.ts).
 * Vérifie que le regroupement en sections rend, et que les entrées ajoutées lors
 * de la refonte (section « Contenu », « Messagerie », « Rôles & permissions »)
 * sont bien exposées. Mode démo = persona admin → la section Administration
 * s'affiche.
 */

test.describe('Navigation admin — structure & entrées', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/?demo=1')
    await page.waitForSelector('nav', { timeout: 8000 })
  })

  test('les sections de navigation sont rendues', async ({ page }) => {
    const nav = page.locator('nav').first()
    // Sections attendues (libellés fr, uppercase via CSS mais texte source normal)
    for (const label of ['Général', 'Planification', 'Personnes', 'Communication', 'Contenu']) {
      await expect(nav.getByText(label, { exact: true }).first()).toBeVisible()
    }
  })

  test('les liens ajoutés à la refonte sont présents', async ({ page }) => {
    const nav = page.locator('nav').first()
    // Messagerie (inbox, /messages) réintégrée dans Communication
    await expect(nav.getByRole('link', { name: /Messagerie/ })).toHaveAttribute('href', /\/messages$/)
    // Prédications + Événements regroupés dans la nouvelle section Contenu
    await expect(nav.getByRole('link', { name: /Prédications/ })).toBeVisible()
    await expect(nav.getByRole('link', { name: /Événements/ })).toBeVisible()
  })

  test('replier une section masque ses liens', async ({ page }) => {
    const nav = page.locator('nav').first()
    const calendrier = nav.getByRole('link', { name: /Calendrier/ })
    await expect(calendrier).toBeVisible()
    // Clique sur l'en-tête repliable "Planification"
    await nav.getByText('Planification', { exact: true }).first().click()
    await expect(calendrier).toBeHidden()
  })
})
