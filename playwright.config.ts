import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // One worker, so a timing-sensitive spec sees the same CPU everywhere; fullyParallel lets `--shard` split the run by test, not by file.
  fullyParallel: true,
  workers: 1,
  // English by default: the demo follows the browser's language, and the specs read its English labels.
  use: { baseURL: 'http://127.0.0.1:5199', viewport: { width: 1280, height: 800 }, locale: 'en-US' },
  // WebKit runs only the specs that name it: a phone's Safari moves focus and fires events differently from Chromium.
  projects: [
    { name: 'chromium', testIgnore: /\.webkit\.spec\.ts/ },
    { name: 'webkit', testMatch: /\.webkit\.spec\.ts/, use: { ...devices['iPhone 13'] } }
  ],
  webServer: { command: 'npx vite demo --host 127.0.0.1 --port 5199 --strictPort', url: 'http://127.0.0.1:5199', reuseExistingServer: !process.env.CI }
})
