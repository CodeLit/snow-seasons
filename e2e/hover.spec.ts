import type { Page } from '@playwright/test'
import { boot, expect, hoverEnabled, test } from './helpers'

test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })

const SETTLE_MS = 250

// A flake planted at (640, 400) with the pointer 40 px to its left: when the cursor may push, the flake is thrown to the right
// (about +47 px in 0.4 s in Chromium); when it may not, it only follows its own drift (a few px either way).
const shove = async (page: Page) => {
  await page.mouse.move(500, 400)
  const start = await page.evaluate(() => {
    const flake = (window as any).__seasonFx.container().particles.addParticle({ x: 640, y: 400 })
    ;(window as any).__planted = flake
    return flake.position.x as number
  })
  await page.mouse.move(600, 400, { steps: 5 })
  await page.waitForTimeout(400)
  return (await page.evaluate(() => (window as any).__planted.position.x as number)) - start
}

// Every change of the hover flag with its time, so a short pause cannot slip between two polls.
const watchHover = (page: Page) =>
  page.evaluate(() => {
    const c = (window as any).__seasonFx.container()
    const seen: Array<[boolean, number]> = []
    ;(window as any).__hoverSeen = seen
    const tick = () => {
      const on = c.actualOptions.interactivity.events.onHover.enable as boolean
      if (!seen.length || seen[seen.length - 1]![0] !== on) seen.push([on, performance.now()])
      requestAnimationFrame(tick)
    }
    tick()
  })
const hoverSeen = (page: Page) => page.evaluate(() => (window as any).__hoverSeen as Array<[boolean, number]>)

test.beforeEach(async ({ page }) => {
  await boot(page)
  await page.mouse.move(5, 5)
})

test('a free pointer pushes the flakes', async ({ page }) => {
  expect(await hoverEnabled(page)).toBe(true)
  expect(await shove(page)).toBeGreaterThan(20)
})

// Every season shares the one interaction setup; the art seasons are built on another path (their own images and rest pieces), so a season picked after the load is pinned here.
for (const [season, name] of [['halloween', 'Halloween'], ['valentine', 'Valentine'], ['easter', 'Easter'], ['carnaval', 'Carnival']]) {
  test(`a free pointer pushes the ${name} pieces too`, async ({ page }) => {
    await page.getByRole('button', { name: new RegExp(name, 'i') }).first().click()
    await expect(page.locator('body > div[data-season-fx]')).toHaveCount(1)
    await expect(page.locator(`body > div[data-season-fx="${season}"]`)).toHaveCount(1)
    await expect.poll(() => hoverEnabled(page).catch(() => false)).toBe(true)
    expect(await shove(page)).toBeGreaterThan(20)
  })
}

test('a held button leaves the flakes alone, and the push is back after the release', async ({ page }) => {
  await page.mouse.down()
  expect(await hoverEnabled(page)).toBe(false)
  // The flake's own sideways drift reaches 12 px in 400 ms on a slow runner; a push is about 47.
  expect(await shove(page)).toBeLessThan(20)
  await page.mouse.up()
  await expect.poll(() => hoverEnabled(page)).toBe(true)
  expect(await shove(page)).toBeGreaterThan(20)
})

test('a native link drag pauses the reaction and its end gives it back, with no pointer move after it', async ({ page }) => {
  const link = page.getByRole('link', { name: /GitHub/ }).first()
  const box = (await link.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 120, { steps: 8 })
  expect(await hoverEnabled(page)).toBe(false)
  await page.mouse.up()
  await expect.poll(() => hoverEnabled(page)).toBe(true)
})

test('wheel pauses the reaction and it returns 0.25 s after the last notch', async ({ page }) => {
  await watchHover(page)
  await page.mouse.wheel(0, 120)
  await page.waitForTimeout(600)
  const seen = await hoverSeen(page)
  const off = seen.find(([on]) => !on)
  const back = seen.find(([on], i) => on && i > 0)
  expect(off, 'the wheel never switched the reaction off').toBeDefined()
  expect(back, 'the reaction never came back').toBeDefined()
  expect(back![1] - off![1]).toBeGreaterThan(SETTLE_MS - 60)
  expect(back![1] - off![1]).toBeLessThan(SETTLE_MS + 400)
})

test('pinch and ctrl-wheel zoom pause the reaction', async ({ page }) => {
  await page.evaluate(() => window.dispatchEvent(new Event('gesturestart')))
  expect(await hoverEnabled(page)).toBe(false)
  await page.evaluate(() => window.dispatchEvent(new Event('gestureend')))
  await expect.poll(() => hoverEnabled(page)).toBe(true)

  await watchHover(page)
  await page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -40 })))
  await page.waitForTimeout(600)
  expect((await hoverSeen(page)).map(([on]) => on)).toEqual([true, false, true])
})
