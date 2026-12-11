import { defineConfig, devices } from '@playwright/test'

// Parcours de formation, joué sur l'app entière en local (voir e2e-formation/start.mjs).
//   npm run test:formation                       ordinateur et Android
//   SAFARI=1 npm run test:formation              ajoute l'iPhone (npx playwright install webkit)
// CHROME=1 utilise le Chrome installé au lieu du Chromium de Playwright.
const chrome = process.env.CHROME ? { channel: 'chrome' } : {}

export default defineConfig({
  testDir: './e2e-formation',
  // Les tests partagent une base : ils s'exécutent l'un après l'autre.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'fr-FR',
    // Un service worker intercepterait les requêtes redirigées par les tests.
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'ordinateur', use: { ...devices['Desktop Chrome'], ...chrome } },
    { name: 'android', use: { ...devices['Pixel 7'], ...chrome } },
    ...(process.env.SAFARI ? [{ name: 'iphone', use: { ...devices['iPhone 13'] } }] : []),
  ],
  webServer: [
    { command: 'node --no-warnings e2e-formation/start.mjs', url: 'http://localhost:8787/api/health', timeout: 120_000, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 } },
  ],
})
