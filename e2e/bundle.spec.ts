import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { expect, test } from './helpers'

// Needs `npm run build`. The page is a bare HTML file: one module script, no import map, no bundler.
const PAGE = `<!doctype html><title>plain</title><h1>Plain page</h1><codelit-credit></codelit-credit><season-controls></season-controls>
<script type="module">
  import { createSeasonFx, defineSeasonControls } from './dist/snow-seasons.bundle.js'
  import { defineCredit } from './dist/credit.bundle.js'
  defineCredit()
  defineSeasonControls()
  window.fx = createSeasonFx()
</script>`

/** Serves PAGE and dist/ from a made-up origin, and collects what was requested and every console or page error. */
const serve = async (page: Page, headers: Record<string, string> = {}) => {
  const requested: string[] = []
  const errors: string[] = []
  await page.route('http://plain.test/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    requested.push(pathname)
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', headers, body: PAGE })
    const file = fileURLToPath(new URL(`..${pathname}`, import.meta.url))
    await route.fulfill({ contentType: pathname.endsWith('.woff2') ? 'font/woff2' : 'text/javascript', body: await readFile(file) })
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto('http://plain.test/?snow=1')
  await page.waitForFunction(() => (window as any).fx?.container?.particles?.count > 0)
  return { requested, errors }
}

test('the self-contained bundles run on a plain page', async ({ page }) => {
  const { requested, errors } = await serve(page)
  expect(errors).toEqual([])
  // The engine came in as chunks of the bundle, after the page had loaded.
  expect(requested.filter((p) => p.startsWith('/dist/bundle/')).length).toBeGreaterThan(5)
  await expect(page.locator('codelit-credit a')).toHaveText('Codelit')
  await expect.poll(() => requested.some((p) => p.startsWith('/dist/caveat-'))).toBe(true)
})

// A strict site refuses strings assigned to innerHTML and the like; the credit and the snow must not need them.
test('the snow and the credit render under require-trusted-types-for', async ({ page }) => {
  const { errors } = await serve(page, { 'Content-Security-Policy': "require-trusted-types-for 'script'" })
  expect(errors).toEqual([])
  await expect(page.locator('codelit-credit a')).toHaveText('Codelit')
  await expect(page.locator('season-controls button').first()).toBeVisible()
})

test('the controls set the amount of snow and the choice to switch it off survives a reload', async ({ page }) => {
  await serve(page)
  const count = () => page.evaluate(() => (window as any).fx.container?.particles.count ?? 0)
  const slider = page.locator('season-controls input')
  const button = page.locator('season-controls button').first()

  const before = await count()
  await button.hover() // the slider opens on hover
  await slider.fill('1')
  await expect.poll(count).toBeGreaterThan(before * 1.5)
  await slider.fill('0.1')
  await expect.poll(count).toBeLessThan(before)

  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(count).toBe(0)

  await page.reload()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await page.waitForTimeout(1000)
  expect(await count()).toBe(0)

  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(count).toBeGreaterThan(0)
})
