import type { Page } from '@playwright/test'
import { bootFrozen, expect, test, layers } from './helpers'

const MAX_DRIFT = 8

// A flake that left the bottom is born again at a random spot on the top edge in each field: a new flake, not a carried one.
const carried = (spot: { y: number }, was: { y: number }) => spot.y >= 0 && was.y >= 0

// The two fields at hand: the old one (still fading out) and the new one, as plain positions in CSS px.
const spots = (page: Page) =>
  page.evaluate(() => {
    const w = window as any
    const read = (c: any) => c.particles.filter((p: any) => !p.destroyed).map((p: any) => ({ x: p.position.x, y: p.position.y }))
    return { old: read(w.__old), next: read(w.__seasonFx.container()) }
  })

// A DOM click: a real mouse resting over the field would repulse flakes in the old and the new layer by different amounts.
const pick = (page: Page, name: string) => page.getByRole('button', { name }).evaluate((el) => (el as HTMLElement).click())

// The controller has no container while the new field loads, so a gone one is not a switch yet. Returns the simulated ms that wait took.
const switched = async (page: Page) => {
  let waited = 0
  while (!(await page.evaluate(() => {
    const now = (window as any).__seasonFx.container()
    return now && now !== (window as any).__old
  }))) {
    await page.clock.runFor(50)
    waited += 50
  }
  return waited
}

// The new flakes take the old ones' spots when the switch starts, and the old field keeps falling (about 0.07 px/ms) while the new
// season's chunk loads, so the drift allowed grows with that wait: a cold load must not fail the check, a respawn at the top still would.
const FALL_PX_PER_MS = 0.07

test.beforeEach(async ({ page }) => {
  await bootFrozen(page)
  await page.clock.runFor(3000)
})

test('a season switch keeps every flake where it is and eases the count', async ({ page }) => {
  const before = await page.evaluate(() => {
    const w = window as any
    w.__old = w.__seasonFx.container()
    return w.__old.particles.filter((p: any) => !p.destroyed).length as number
  })
  await pick(page, 'Easter')
  const waited = await switched(page)
  const { old, next } = await spots(page)
  await page.clock.runFor(100)

  // Both fields are on screen at once: the old one fading, the new one rising. Neither is ever empty.
  await expect(layers(page)).toHaveCount(2)
  expect(await layers(page).first().evaluate((el) => (el as HTMLElement).style.opacity)).toBe('0')
  expect(old).toHaveLength(before)
  expect(next.length).toBeGreaterThan(0)
  expect(next.length).toBeLessThan(before)

  // Each new flake sits where the old one it took over is now: no respawn at the top.
  next.forEach((spot: { x: number; y: number }, i: number) => {
    expect(Math.hypot(spot.x - old[i].x, spot.y - old[i].y)).toBeLessThan(MAX_DRIFT + waited * FALL_PX_PER_MS)
  })

  await page.clock.runFor(900)
  await expect(layers(page)).toHaveCount(1)
})

test('a second switch in the middle of the first starts from where the flakes are', async ({ page }) => {
  await page.evaluate(() => ((window as any).__old = (window as any).__seasonFx.container()))
  await pick(page, 'Easter')
  await switched(page)
  await page.clock.runFor(200)
  await page.evaluate(() => ((window as any).__old = (window as any).__seasonFx.container()))
  await pick(page, "Valentine's")
  await switched(page)
  await page.clock.runFor(100)

  const { old, next } = await spots(page)
  next.forEach((spot: { x: number; y: number }, i: number) => {
    if (carried(spot, old[i])) expect(Math.hypot(spot.x - old[i].x, spot.y - old[i].y)).toBeLessThan(MAX_DRIFT)
  })
})
