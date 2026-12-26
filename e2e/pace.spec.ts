import type { Page } from '@playwright/test'
import { expect, setLevel, test } from './helpers'

// The calibration is on-screen px/s on a 1728 px wide display: the reference look falls at 60, full intensity at 209.
test.use({ viewport: { width: 1728, height: 1000 } })
test.setTimeout(8 * 60 * 1000)

const REFERENCE = 60
const FULL = 209
const TOLERANCE = 0.15
const STEP_MS = 500

const spots = (page: Page) =>
  page.evaluate(() =>
    (window as any).__seasonFx
      .container()
      .particles.filter((p: any) => !p.destroyed)
      .map((p: any) => ({ id: p.id, x: p.position.x, y: p.position.y }))
  )

// Mean px/s down and across over `seconds`; a flake that wrapped in between is not a measurement.
const measure = async (page: Page, seconds: number) => {
  const down: number[] = []
  const across: number[] = []
  let before = await spots(page)
  for (let t = 0; t < seconds * 1000; t += STEP_MS) {
    await page.clock.runFor(STEP_MS)
    const after = await spots(page)
    const was = new Map(before.map((p: any) => [p.id, p]))
    for (const p of after) {
      const q: any = was.get(p.id)
      // Neither a wrap to the top nor one to the other side is a step.
      if (!q || p.y - q.y < -50 || Math.abs(p.x - q.x) > 50) continue
      down.push(((p.y - q.y) * 1000) / STEP_MS)
      across.push((Math.abs(p.x - q.x) * 1000) / STEP_MS)
    }
    before = after
  }
  const mean = (list: number[]) => list.reduce((sum, v) => sum + v, 0) / list.length
  return { down: mean(down), across: mean(across) }
}

const pick = (page: Page, name: string) => page.getByRole('button', { name }).evaluate((el) => (el as HTMLElement).click())

test.beforeEach(async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0, undefined, { polling: 50 })
  await page.clock.runFor(5000)
})

test('snow falls at 60 px/s at the default level and 209 px/s at full', async ({ page }) => {
  const reference = await measure(page, 10)
  console.log(`pace: default ${reference.down.toFixed(1)} px/s down, ${reference.across.toFixed(1)} across`)
  expect(Math.abs(reference.down / REFERENCE - 1)).toBeLessThan(TOLERANCE)

  await setLevel(page, 1)
  await page.clock.runFor(10_000)
  const full = await measure(page, 10)
  console.log(`pace: full ${full.down.toFixed(1)} px/s down, ${full.across.toFixed(1)} across`)
  expect(Math.abs(full.down / FULL - 1)).toBeLessThan(TOLERANCE)

  // Back at the reference level the flakes slow down again.
  await setLevel(page, 0.5)
  await page.clock.runFor(10_000)
  expect(Math.abs((await measure(page, 10)).down / REFERENCE - 1)).toBeLessThan(TOLERANCE)
})

test('the sideways drift at full intensity does not grow over two minutes', async ({ page }) => {
  await setLevel(page, 1)
  await page.clock.runFor(10_000)
  const early = await measure(page, 10)
  await page.clock.runFor(120_000)
  const late = await measure(page, 10)
  console.log(`pace: sideways ${early.across.toFixed(1)} px/s early, ${late.across.toFixed(1)} after 120 s`)
  expect(late.across / early.across).toBeGreaterThan(0.85)
  expect(late.across / early.across).toBeLessThan(1.15)
  expect(late.down / early.down).toBeGreaterThan(0.85)
  expect(late.down / early.down).toBeLessThan(1.15)
})

test('the other seasons stay calmer than snow at the same level', async ({ page }) => {
  const snow = (await measure(page, 10)).down
  for (const name of ['Halloween', 'Valentine', 'Easter', 'Carnaval']) {
    await pick(page, name)
    await page.clock.runFor(10_000)
    const season = (await measure(page, 10)).down
    console.log(`pace: ${name} ${season.toFixed(1)} px/s down`)
    expect(season).toBeLessThan(snow)
    expect(season).toBeGreaterThan(5)
  }
})
