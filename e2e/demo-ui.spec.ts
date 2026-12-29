import type { Page } from '@playwright/test'
import { boot, expect, setLevel, test, show } from './helpers'

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

test('the title is the same in every language, share cards included', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('seasonFxDemoLang', 'ru'))
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('Снег, который остаётся')
  await expect(page).toHaveTitle('snow-seasons by Codelit')
  for (const meta of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) await expect(page.locator(meta)).toHaveAttribute('content', 'snow-seasons by Codelit')
})

test('the code card switches framework by its tabs and copies the snippet', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.clock.install()
  await page.goto('/')
  await show(page, 'code')
  const snippet = page.getByTestId('snippet')
  for (const [id, source] of [['react', 'snow-seasons/react'], ['js', 'createSeasonFx'], ['ts', 'SeasonFxOptions'], ['vue', 'snow-seasons/vue']] as const) {
    const tab = page.getByTestId(`code-${id}`)
    await tab.click()
    await expect(tab).toHaveAttribute('aria-pressed', 'true')
    await expect(tab.locator('svg path')).toHaveCount(1)
    await expect(snippet).toContainText(source)
    expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(32)
  }
  const copy = page.getByTestId('copy')
  expect((await copy.boundingBox())!.height).toBe(28)
  await copy.click()
  await expect(copy).toHaveText('Copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await snippet.textContent())
  await page.clock.runFor(2100)
  await expect(copy).toHaveText('Copy')
})

test('every panel control survives a reload', async ({ page }) => {
  await page.goto('/')
  const boxes = ['cursor', 'piles', 'melt', 'melt-hover', 'melt-select', 'snowballs', 'roofs', 'keep', 'band', 'brand']
  const sliders = { density: '2', size: '1.5', speed: '0.5' }
  const state = async () => ({
    boxes: await Promise.all([...boxes, 'date-easter'].map((id) => page.getByTestId(id).isChecked())),
    sliders: await Promise.all(['intensity', ...Object.keys(sliders)].map((id) => page.getByTestId(id).inputValue())),
    pressed: await page.locator('.panel [aria-pressed="true"]').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label') ?? el.textContent!.trim())),
    flake: await page.getByTestId('flake-round').isChecked(),
    effect: await page.getByTestId('toggle').textContent(),
    background: await background(page)
  })
  // The boxes first: the brand one is enabled only while Christmas is forced.
  await show(page, 'look')
  for (const id of boxes) await page.getByTestId(id).click()
  await setLevel(page, 0.8)
  for (const [id, value] of Object.entries(sliders)) if (id !== 'size') await page.getByTestId(id).fill(value)
  await show(page, 'flakes')
  await page.getByTestId('size').fill(sliders.size)
  await page.getByTestId('flake-round').uncheck()
  await show(page, 'season')
  await page.getByTestId('date-easter').uncheck()
  await page.getByRole('button', { name: 'Halloween', exact: true }).click()
  await show(page, 'page')
  await page.getByRole('button', { name: 'Dark #172554' }).click()
  await show(page, 'code')
  await page.getByTestId('code-react').click()
  await show(page, 'page')
  await page.getByTestId('toggle').click()
  await expect(page.getByTestId('toggle')).toHaveText('Effect off')
  await expect(page).toHaveURL(/\?season=halloween$/)
  const before = await state()
  expect(before.background).toBe('rgb(23, 37, 84)')

  await page.reload()
  await expect.poll(state).toEqual(before)

  // Back to the calendar, then an explicit ?season= wins over what was last shown.
  await show(page, 'season')
  await page.getByTestId('date-easter').check()
  await expect(page).toHaveURL(/\?calendar=$/)
  await page.reload()
  await expect(page.locator('.chip-main[aria-pressed="true"]')).toHaveCount(0)
  await page.goto('/?season=easter')
  await expect(page.getByRole('button', { name: 'Easter', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('a swatch applies its colour, copies the hex and keeps its tip up long enough to read', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await boot(page)
  await show(page, 'page')
  const tip = page.locator('.tip')
  const swatch = page.getByRole('button', { name: 'Blue #bcd4ee' })
  await swatch.hover()
  await expect(tip).toHaveText('#bcd4ee')
  await swatch.click()
  await expect(tip).toHaveText('#bcd4ee · Copied')
  expect(await background(page)).toBe('rgb(188, 212, 238)')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('#bcd4ee')
  await page.mouse.move(5, 5)
  await expect(tip).toBeVisible()
  await expect(tip).toBeHidden({ timeout: 4000 })
})

test('a season chip previews its season, and its calendar toggle hands the choice back to the date', async ({ page }) => {
  await boot(page)
  await show(page, 'season')
  const easter = page.getByRole('button', { name: 'Easter', exact: true })
  await easter.click()
  await expect(easter).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/\?season=easter$/)
  const date = page.getByTestId('date-easter')
  await expect(date).toBeChecked()
  await date.uncheck()
  await expect(date).not.toBeChecked()
  await expect(easter).toHaveAttribute('aria-pressed', 'false')
  await expect(page).toHaveURL(/\?calendar=$/)
  await show(page, 'code')
  await expect(page.getByTestId('snippet')).toContainText("except: ['easter']")
})

test('every panel section fits one 900 px screen at desktop width', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await boot(page)
  const panel = page.locator('aside.panel')
  for (const section of ['season', 'page', 'look', 'flakes', 'code'] as const) {
    await show(page, section)
    expect(await panel.evaluate((el) => el.scrollHeight)).toBeLessThanOrEqual(884)
    const clipped = await panel.locator('.chip, .chip-main, .btn').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent!.trim()))
    expect(clipped).toEqual([])
  }
})

test('the background picker recolours the page, keeps the text readable and the snow follows', async ({ page }) => {
  await boot(page)
  await show(page, 'page')
  const swatch = page.getByRole('button', { name: 'Blue #bcd4ee' })
  await expect(swatch).toHaveAttribute('data-tip', '#bcd4ee')
  await swatch.click()
  expect(await background(page)).toBe('rgb(188, 212, 238)')

  // The lowest WCAG contrast of the text that sits straight on the page.
  const worst = () =>
    page.evaluate(() => {
      const lum = (css: string) => css.match(/\d+/g)!.slice(0, 3).map((v) => +v / 255).reduce((s, v, i) => s + (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!, 0)
      const back = lum(getComputedStyle(document.body).backgroundColor)
      return Math.min(...[...document.querySelectorAll('main h1, main h2, main p')].map((el) => {
        const front = lum(getComputedStyle(el).color)
        return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05)
      }))
    })
  // The fill baked into the flake textures.
  const flakeFill = () =>
    page.evaluate(() => {
      const image = (window as any).__seasonFx.container()?.options.particles.shape.options.image?.[0]
      return image ? /fill="([^"]+)"/.exec(decodeURIComponent(image.src))![1] : ''
    })

  for (const [color, theme] of [['#777777', 'light'], ['#5b2333', 'dark'], ['#ffffff', 'light']] as const) {
    await show(page, 'page')
    await page.getByTestId('bg-custom').fill(color)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    expect(await worst()).toBeGreaterThanOrEqual(4.5)
    // A mid grey is left out: the package draws its own line between light and dark there.
    if (color === '#5b2333') await expect.poll(flakeFill).toBe('#f8fafc')
    if (color === '#ffffff') await expect.poll(flakeFill).not.toBe('#f8fafc')
  }
})
