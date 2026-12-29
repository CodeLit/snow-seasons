import type { Page } from '@playwright/test'
import { bootFrozen, expect, pileSnow, test } from './helpers'

test.use({ viewport: { width: 1280, height: 800 } })
test.setTimeout(4 * 60 * 1000)

const MINUTE = 60_000
// The pile slider's last stop has no limit.
const STOPS = 6

const setStop = (page: Page, stop: number) =>
  page.getByTestId('pile-height').evaluate((input: HTMLInputElement, value) => {
    input.value = String(value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, stop)

// The heading pile's canvas: how far it reaches above the heading (its cap), its height, and where the snow starts, in CSS px from the canvas top.
const pile = (page: Page) =>
  page.locator('main h1 canvas.season-fx-pile').evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let first = canvas.height
    for (let y = 0; y < canvas.height && first === canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (data[(y * canvas.width + x) * 4 + 3]! >= 128) { first = y; break }
    const k = canvas.getBoundingClientRect().height / canvas.height
    return { cap: -parseFloat(canvas.style.top), height: canvas.getBoundingClientRect().height, top: first * k }
  })

// Snow fed straight onto the elements in rounds, then a minute of ordinary snowfall on the fake clock.
const snow = async (page: Page, rounds: number, minutes = 0) => {
  await pileSnow(page, 'main h1, main h2, .roof-card', rounds)
  for (let t = 0; t < minutes * MINUTE; t += 5000) await page.clock.runFor(5000)
}

test('the default pile stays at 4 px; an unlimited one rises to the element height and the viewport and stops there', async ({ page }) => {
  await bootFrozen(page)
  await snow(page, 14)
  const normal = await pile(page)
  expect(normal.cap).toBe(4)

  await setStop(page, STOPS)
  await snow(page, 60)
  const endless = await pile(page)
  const heading = await page.locator('main h1').evaluate((el) => el.getBoundingClientRect().height)
  // The cap is the element's own height, and the snow never reaches past the viewport.
  expect(endless.cap).toBe(Math.min(Math.round(heading), 800))
  expect(endless.cap).toBeGreaterThan(normal.cap * 4)
  expect(endless.height - endless.top, 'the snow rose well above the default').toBeGreaterThan(normal.height - normal.top + 10)
  expect(endless.height).toBeLessThanOrEqual(heading + 800)

  // Two more minutes of snow on top of it: the pile may still fill out, but never past its cap, and no frame ran long on the way.
  await snow(page, 0, 2)
  const later = await pile(page)
  expect(later.cap).toBe(endless.cap)
  expect(later.height).toBe(endless.height)
  expect(later.top).toBeGreaterThanOrEqual(0)
  expect(await page.evaluate(() => Math.max(0, ...(window as any).__longTasks))).toBeLessThan(200)
})

test('a pile height of 0 leaves the headings bare and keeps the roofs', async ({ page }) => {
  await bootFrozen(page)
  await setStop(page, 0)
  await snow(page, 14)
  await expect(page.locator('main h1 canvas.season-fx-pile')).toHaveCount(0)
  await expect(page.locator('main h2 canvas.season-fx-pile')).toHaveCount(0)
  expect(await page.locator('.roof-card canvas.season-fx-pile').count()).toBeGreaterThan(0)
})
