import type { Page } from '@playwright/test'
import { bootFrozen, expect, show, test, untilFlakes } from './helpers'

const ROUND = 'M31 16a15 15 0 1 1-30 0a15 15 0 1 1 30 0z'
const KINDS = 8

// The outline paths of the images the particles pick from, one per shape and colour.
const paths = (page: Page) =>
  page.evaluate(() => {
    const images: Array<{ src: string }> = (window as any).__seasonFx.container().options.particles.shape.options.image
    return images.map((image) => /d="([^"]+)"/.exec(decodeURIComponent(image.src))![1])
  })

const shapes = async (page: Page) => new Set(await paths(page))

test.beforeEach(async ({ page }) => {
  await bootFrozen(page)
  await show(page, 'flakes')
})

test('every shape is on by default and the size slider lives in the same tab', async ({ page }) => {
  await expect(page.locator('.flake-tiles input:checked')).toHaveCount(KINDS)
  await expect(page.getByTestId('size')).toBeVisible()
  expect((await shapes(page)).size).toBe(KINDS)
  await show(page, 'look')
  await expect(page.getByTestId('size')).toBeHidden()
})

test('ticking shapes narrows the snowfall to them, and the code panel says so', async ({ page }) => {
  for (const id of ['simple', 'lace-1', 'lace-2', 'lace-3', 'lace-4', 'lace-5']) await page.getByTestId(`flake-${id}`).uncheck()
  await untilFlakes(page)
  expect((await shapes(page)).size).toBe(2)
  await show(page, 'code')
  await expect(page.getByTestId('snippet')).toContainText("flakes=\"['round', 'lace-6']\"")
})

test('a round flake is a dot in a season colour', async ({ page }) => {
  for (const id of ['simple', 'lace-1', 'lace-2', 'lace-3', 'lace-4', 'lace-5', 'lace-6']) await page.getByTestId(`flake-${id}`).uncheck()
  await untilFlakes(page)
  expect([...(await shapes(page))]).toEqual([ROUND])
  const fills = await page.evaluate(() =>
    (window as any).__seasonFx.container().options.particles.shape.options.image.map((image: { src: string }) => /fill="([^"]+)"/.exec(decodeURIComponent(image.src))![1])
  )
  expect(fills.length).toBeGreaterThan(0)
  expect(fills.every((fill: string) => /^#[0-9a-f]{6}$/i.test(fill))).toBe(true)
})

test('the last ticked shape cannot be switched off', async ({ page }) => {
  for (const id of ['simple', 'lace-1', 'lace-2', 'lace-3', 'lace-4', 'lace-5', 'lace-6']) await page.getByTestId(`flake-${id}`).uncheck()
  await page.getByTestId('flake-round').click()
  await expect(page.getByTestId('flake-round')).toBeChecked()
  await expect(page.locator('.flake-tiles input:checked')).toHaveCount(1)
})

test('the choice survives a reload', async ({ page }) => {
  await page.getByTestId('flake-simple').uncheck()
  await page.reload()
  await untilFlakes(page)
  await expect(page.getByTestId('flake-simple')).not.toBeChecked()
  expect((await shapes(page)).size).toBe(KINDS - 1)
})
