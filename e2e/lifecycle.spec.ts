import { boot, expect, flakes, layers, loops, setLevel, test, show } from './helpers'

test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })

const FADE_MS = 800
const toggle = (page: import('@playwright/test').Page) => page.getByTestId('toggle')

test.describe('one engine', () => {
  test('stays one container and one animation loop after toggles, theme flips, resizes and slider moves', async ({ page }) => {
    await boot(page)
    await show(page, 'page')
    await page.waitForTimeout(500)
    const before = await loops(page)

    for (let i = 0; i < 5; i++) {
      await toggle(page).click()
      await toggle(page).click()
      await page.getByRole('button', { name: i % 2 ? 'Dark' : 'Light', exact: true }).click()
      await page.setViewportSize({ width: 1280 - i * 40, height: 800 - i * 30 })
      await setLevel(page, 0.2 + i * 0.1)
    }
    await setLevel(page, 0.5)
    await page.waitForFunction(() => document.querySelectorAll('body > div[data-season-fx]').length === 1, undefined, { timeout: 5000 })
    await page.waitForTimeout(FADE_MS + 500)

    await expect(layers(page)).toHaveCount(1)
    expect(await page.evaluate(() => document.querySelectorAll('body > div[data-season-fx] canvas').length)).toBe(1)
    expect(Math.abs((await loops(page)) - before)).toBeLessThan(0.2)
  })

  test('a single restart leaves no second layer behind', async ({ page }) => {
    await boot(page)
    await show(page, 'season')
    await page.getByRole('button', { name: 'Halloween', exact: true }).click()
    await page.getByRole('button', { name: 'Christmas', exact: true }).click()
    await page.waitForTimeout(FADE_MS + 1000)
    await expect(layers(page)).toHaveCount(1)
    await expect(layers(page)).toHaveAttribute('data-season-fx', 'christmas')
  })
})

test.describe('switching off and on', () => {
  test('off then on brings the same number of flakes back', async ({ page }) => {
    await boot(page)
    await show(page, 'page')
    const before = await flakes(page)
    await toggle(page).click()
    await expect(layers(page)).toHaveCount(0, { timeout: FADE_MS + 2000 })
    await toggle(page).click()
    await page.waitForFunction(() => (window as any).__seasonFx.container()?.particles.count > 0)
    await expect(layers(page)).toHaveCount(1)
    expect(await flakes(page)).toBe(before)
  })

  test('off, reload, on: the choice is remembered and on works after a reload', async ({ page }) => {
    await boot(page)
    await show(page, 'page')
    await toggle(page).click()
    await expect(layers(page)).toHaveCount(0, { timeout: FADE_MS + 2000 })
    await page.reload()
    await expect(toggle(page)).toHaveText('Effect off')
    await page.waitForTimeout(1000)
    await expect(layers(page)).toHaveCount(0)
    await toggle(page).click()
    await page.waitForFunction(() => (window as any).__seasonFx.container()?.particles.count > 0)
    await expect(layers(page)).toHaveCount(1)
  })

  test('quick toggling ends in the state of the last click, with one layer or none', async ({ page }) => {
    await boot(page)
    await show(page, 'page')
    for (let i = 0; i < 7; i++) await toggle(page).click({ delay: 0 })
    await expect(toggle(page)).toHaveText('Effect off')
    await expect(layers(page)).toHaveCount(0, { timeout: FADE_MS + 2000 })
    for (let i = 0; i < 6; i++) await toggle(page).click({ delay: 0 })
    await expect(toggle(page)).toHaveText('Effect off')
    await toggle(page).click()
    await page.waitForFunction(() => (window as any).__seasonFx.container()?.particles.count > 0)
    await page.waitForTimeout(FADE_MS + 500)
    await expect(layers(page)).toHaveCount(1)
  })

  test('the fade is half done at 0.4 s and the layer is gone after 0.8 s', async ({ page }) => {
    await boot(page)
    await show(page, 'page')
    await page.waitForTimeout(FADE_MS + 200)
    const opacity = () => layers(page).evaluate((el) => Number(getComputedStyle(el).opacity))
    await toggle(page).click()
    await page.waitForTimeout(400)
    const mid = await opacity()
    expect(mid).toBeGreaterThan(0.05)
    expect(mid).toBeLessThan(0.95)
    await expect(layers(page)).toHaveCount(0, { timeout: FADE_MS + 1500 })
  })
})

test.describe('intensity', () => {
  test('flake counts follow 0.2, 0.5 and 1, and zero is off', async ({ page }) => {
    await boot(page)
    const at = async (level: number) => {
      await setLevel(page, level)
      await page.waitForTimeout(300)
      return flakes(page)
    }
    const half = await at(0.5)
    expect(Math.abs((await at(0.2)) - half * 0.4)).toBeLessThanOrEqual(2)
    expect(Math.abs((await at(1)) - half * 2)).toBeLessThanOrEqual(2)
    expect(Math.abs((await at(0.5)) - half)).toBeLessThanOrEqual(1)

    await setLevel(page, 0)
    await expect(toggle(page)).toHaveText('Effect off')
    await expect(layers(page)).toHaveCount(0, { timeout: FADE_MS + 2000 })
  })

  test('mute then unmute restores the level that was set', async ({ page }) => {
    await boot(page)
    await show(page, 'page')
    await setLevel(page, 0.8)
    await page.waitForTimeout(300)
    const loud = await flakes(page)
    await toggle(page).click()
    await expect(layers(page)).toHaveCount(0, { timeout: FADE_MS + 2000 })
    await toggle(page).click()
    await page.waitForFunction(() => (window as any).__seasonFx.container()?.particles.count > 0)
    expect(await flakes(page)).toBe(loud)
    await show(page, 'look')
    await expect(page.getByTestId('intensity')).toHaveValue('0.8')
  })
})
