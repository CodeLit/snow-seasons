import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  // English by default: the demo follows the browser's language, and the specs read its English labels.
  use: { baseURL: 'http://127.0.0.1:5199', viewport: { width: 1280, height: 800 }, locale: 'en-US' },
  webServer: { command: 'npx vite demo --host 127.0.0.1 --port 5199 --strictPort', url: 'http://127.0.0.1:5199', reuseExistingServer: !process.env.CI }
})
