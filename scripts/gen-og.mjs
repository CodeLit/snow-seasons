// Social cards for the demo: og.png (page without the effect) and og-christmas.png (snow and piles).
//   npm run demo   (in another terminal), then: node scripts/gen-og.mjs http://127.0.0.1:5173/
import { chromium } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const url = process.argv[2]
if (!url) throw new Error('usage: node scripts/gen-og.mjs <demo url>')
const out = (name) => fileURLToPath(new URL(`../demo/public/${name}`, import.meta.url))

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'dark' })
await page.goto(url)
await page.waitForFunction(() => window.__seasonFx?.container?.()?.particles?.count > 0)
await page.waitForTimeout(14000)
await page.screenshot({ path: out('og-christmas.png') })

await page.getByTestId('toggle').click()
await page.waitForTimeout(1500)
await page.screenshot({ path: out('og.png') })
await browser.close()
