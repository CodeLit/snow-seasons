import { expect, test, type Page } from '@playwright/test'

const SECOND = 1000
const MINUTE = 60 * SECOND

// A small page keeps the 18 750 simulated frames of five minutes affordable.
test.use({ viewport: { width: 480, height: 640 } })
test.setTimeout(8 * MINUTE)

// Mean ratio of each flake's current speed to the speed it was born with; 1 means nothing has sped up.
const speedRatio = (page: Page) =>
  page.evaluate(() => {
    const container = (window as any).__seasonFx.container()
    const all = container.particles.filter(() => true)
    const sum = all.reduce((total: number, p: any) => total + Math.hypot(p.velocity.x, p.velocity.y) / Math.hypot(p.initialVelocity.x, p.initialVelocity.y), 0)
    return sum / all.length
  })

// One simulated second per step; with `pointer` the mouse crosses the whole field each second, so every flake is repulsed over and over.
const run = async (page: Page, ms: number, pointer = false) => {
  for (let elapsed = 0; elapsed < ms; elapsed += SECOND) {
    if (pointer) await page.mouse.move(elapsed % (2 * SECOND) ? 40 : 440, 120 + ((elapsed / SECOND) * 83) % 400, { steps: 4 })
    await page.clock.runFor(SECOND)
  }
}

const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)

const expectSteady = (ratio: number) => {
  expect(ratio).toBeGreaterThan(0.9)
  expect(ratio).toBeLessThan(1.1)
}

test.beforeEach(async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0, undefined, { polling: 50 })
})

test('flakes keep their speed over five minutes of idling', async ({ page }) => {
  for (let minute = 1; minute <= 5; minute++) {
    await run(page, MINUTE)
    expectSteady(await speedRatio(page))
  }
})

test('flakes return to their own speed after the pointer has crossed them for a minute', async ({ page }) => {
  await run(page, MINUTE, true)
  await run(page, 5 * SECOND)
  expectSteady(await speedRatio(page))
})

test('flakes keep their speed after the tab was hidden for ten minutes', async ({ page }) => {
  await run(page, 10 * SECOND)
  await setHidden(page, true)
  await page.clock.fastForward(10 * MINUTE)
  await setHidden(page, false)
  await run(page, 30 * SECOND)
  expectSteady(await speedRatio(page))
})
