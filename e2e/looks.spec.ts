import type { Page } from '@playwright/test'
import { bootFrozen, expect, layers, show, test, untilFlakes } from './helpers'

const garland = (page: Page) => page.locator('[data-season-garland]')

// The demo's season chips, on a paused clock: the old layer and garland are gone after their fade.
const pick = async (page: Page, label: string) => {
  await show(page, 'season')
  await page.getByRole('button', { name: label, exact: true }).click()
  await page.clock.runFor(900)
  await untilFlakes(page)
}

const particles = (page: Page) =>
  page.evaluate(() =>
    (window as any).__seasonFx
      .container()
      .particles.filter((p: any) => !p.destroyed)
      .map((p: any) => ({ group: p.group ?? 'piece', shape: p.shape, image: decodeURIComponent(p.image?.source ?? ''), angle: p.rotation ?? 0, x: p.position.x, y: p.position.y }))
  ) as Promise<{ group: string; shape: string; image: string; angle: number; x: number; y: number }[]>

test('the garland hangs along the top at Christmas only and goes with mute', async ({ page }) => {
  await bootFrozen(page, '/?season=christmas')
  await expect(garland(page)).toHaveCount(1)
  const box = (await garland(page).boundingBox())!
  expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, 1280, 10])
  expect(await garland(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')

  for (const label of ['Halloween', "Valentine's", 'Easter', 'Carnival']) {
    await pick(page, label)
    await expect(garland(page)).toHaveCount(0)
  }
  await pick(page, 'Christmas')
  await expect(garland(page)).toHaveCount(1)

  await show(page, 'page')
  await page.getByTestId('toggle').click()
  await page.clock.runFor(900)
  await expect(garland(page)).toHaveCount(0)
  await expect(layers(page)).toHaveCount(0)
})

test('the garland takes its colours from the page, lighter on a dark one', async ({ page }) => {
  await bootFrozen(page, '/?season=christmas')
  const paint = () => garland(page).evaluate((el) => getComputedStyle(el).backgroundImage)
  await show(page, 'page')
  await page.getByRole('button', { name: 'Light', exact: true }).click()
  await page.clock.runFor(200)
  const light = await paint()
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await page.clock.runFor(200)
  expect(await paint()).not.toBe(light)
  await page.evaluate(() => document.documentElement.style.setProperty('--season-garland-gold', 'rgb(1, 2, 3)'))
  expect(await paint()).toContain('rgb(1, 2, 3)')
})

test('the demo remembers the garland switch and writes it into the code only when off', async ({ page }) => {
  await bootFrozen(page, '/?season=christmas')
  await expect(page.getByTestId('garland')).toBeChecked()
  await show(page, 'code')
  await expect(page.getByTestId('snippet')).not.toContainText('garland')
  await show(page, 'season')
  await page.getByTestId('garland').uncheck()
  await page.clock.runFor(900)
  await expect(garland(page)).toHaveCount(0)
  await show(page, 'code')
  await expect(page.getByTestId('snippet')).toContainText(':garland="false"')
  await show(page, 'season')
  await page.reload()
  await untilFlakes(page)
  await expect(page.getByTestId('garland')).not.toBeChecked()
  await expect(garland(page)).toHaveCount(0)
})

test('halloween flies bats and pumpkins among the leaves, under an evening sky', async ({ page }) => {
  await bootFrozen(page, '/?season=halloween')
  const all = await particles(page)
  const of = (group: string) => all.filter((p) => p.group === group)
  expect(of('bat').map((p) => p.shape)).toEqual(Array(5).fill('bat'))
  expect(of('pumpkin').map((p) => p.shape)).toEqual(Array(3).fill('pumpkin'))
  expect(of('piece').length).toBe(18)
  expect(of('bat').length / all.length).toBeLessThan(0.25)

  // Bats fly: after a second they have moved sideways, not only sunk.
  const before = of('bat').map((p) => p.x)
  await page.clock.runFor(1000)
  const after = (await particles(page)).filter((p) => p.group === 'bat').map((p) => p.x)
  expect(after.filter((x, i) => Math.abs(x - before[i]!) > 5).length).toBeGreaterThan(2)

  const sky = () => page.locator('[data-season-sky]').evaluate((el) => (el as HTMLElement).style.background)
  expect((await sky()).match(/linear-gradient/g)).toHaveLength(2)
  const bat = () => page.evaluate(() => (window as any).__seasonFx.container().actualOptions.particles.groups.bat.shape.options.bat.color as string)
  await show(page, 'page')
  await page.getByRole('button', { name: 'Light', exact: true }).click()
  await page.clock.runFor(300)
  const onLight = await bat()
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await page.clock.runFor(300)
  await untilFlakes(page)
  expect(await bat()).not.toBe(onLight)
})

test("valentine's hearts stay upright", async ({ page }) => {
  await bootFrozen(page, '/?season=valentine')
  await page.clock.runFor(3000)
  const tilts = (await particles(page)).map((p) => Math.abs(Math.atan2(Math.sin(p.angle), Math.cos(p.angle))))
  expect(tilts.length).toBeGreaterThan(0)
  expect(Math.max(...tilts)).toBeLessThanOrEqual((20 * Math.PI) / 180 + 0.001)
})

test('easter falls as blossoms and notched petals', async ({ page }) => {
  await bootFrozen(page, '/?season=easter')
  const images = (await particles(page)).map((p) => p.image)
  expect(images.some((svg) => svg.includes('M10 19C3 15'))).toBe(true)
  expect(images.join('')).not.toContain('<ellipse')
})

test('carnival throws squares, dots and curled streamers', async ({ page }) => {
  await bootFrozen(page, '/?season=carnaval')
  const images = (await particles(page)).map((p) => p.image)
  expect(images).toHaveLength(48)
  for (const shape of ['<rect', '<circle', '<path']) expect(images.some((svg) => svg.includes(shape))).toBe(true)
})
