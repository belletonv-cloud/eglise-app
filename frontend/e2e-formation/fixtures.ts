import { test as base, expect, type Browser, type Page } from '@playwright/test'

export const API = 'http://localhost:8787'

// Ouvre l'app en tant qu'un membre donné. En mode démo l'app s'annonce comme
// admin : l'en-tête est remplacé pour que l'API applique les droits du membre.
async function openAs(browser: Browser, options: object, email: string, path: string): Promise<Page> {
  const context = await browser.newContext(options)
  await context.route(`${API}/**`, (r) => r.continue({ headers: { ...r.request().headers(), 'x-demo-email': email } }))
  // Filet de sécurité : aucun test ne doit atteindre la production.
  await context.route(/belletonv\.workers\.dev/, (r) => r.abort())
  // Le lecteur YouTube n'est pas l'objet de ces tests, et dépend du réseau.
  await context.route(/youtube-nocookie\.com/, (r) => r.fulfill({ contentType: 'text/html', body: 'vidéo' }))
  const page = await context.newPage()
  await page.goto(`${path}${path.includes('?') ? '&' : '?'}demo=1`)
  return page
}

export const test = base.extend<{ as: (who: string, path: string) => Promise<Page> }>({
  as: async ({ browser, contextOptions, isMobile, viewport, userAgent, hasTouch, deviceScaleFactor, baseURL, locale, serviceWorkers }, use) => {
    const pages: Page[] = []
    await use(async (who, path) => {
      const options = { ...contextOptions, isMobile, viewport, userAgent, hasTouch, deviceScaleFactor, baseURL, locale, serviceWorkers }
      const page = await openAs(browser, options, `${who}@demo.church`, path)
      pages.push(page)
      return page
    })
    for (const p of pages) await p.context().close()
  },
})

export const api = (who: string) => ({ headers: { 'x-demo-email': `${who}@demo.church` } })

export { expect }
