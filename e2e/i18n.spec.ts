import { expect, test, show } from './helpers'
import type { Page } from '@playwright/test'

// The list leaves out the language in use, so a walk through all twelve starts from the one the page opens in and ends on it again.
const CODES = ['ru', 'uk', 'es', 'pt', 'de', 'fr', 'it', 'zh', 'ja', 'ko', 'kk', 'en']

const credit = (page: Page, variant = 'byline') =>
  page.locator(`codelit-credit[variant="${variant}"]`).evaluate((host) => host.shadowRoot!.querySelector('span')!.textContent!.replace(/\s+/g, ' ').trim())
const htmlLang = (page: Page) => page.evaluate(() => document.documentElement.lang)
// The closed field shows the language in use; the SDK picker arrives after mount.
const field = (page: Page) => page.locator('.lang .multiselect')
const shown = (page: Page) => page.locator('.lang .multiselect-single-label .language-text')
const choose = async (page: Page, code: string) => {
  await field(page).click()
  await page.locator(`.lang div[data-lang-code="${code}"]`).click()
}

test('the demo reads the browser language, English by default, and the credit follows', async ({ page }) => {
  await page.goto('/')
  await expect(shown(page)).toContainText('English')
  await expect(page.locator('h1')).toHaveText('Snow that sticks')
  expect(await htmlLang(page)).toBe('en')
  expect(await credit(page)).toBe('by Codelit')
})

test.describe('a Japanese browser', () => {
  test.use({ locale: 'ja-JP' })
  test('opens in Japanese, credit included', async ({ page }) => {
    await page.goto('/')
    await expect(shown(page)).toContainText('日本語')
    await expect(page.locator('h1')).toHaveText('積もる雪')
    expect(await credit(page, 'foot')).toBe('Codelit 制作')
  })
})

test.describe('a browser in a language the demo lacks', () => {
  test.use({ locale: 'ar-EG' })
  test('opens in English', async ({ page }) => {
    await page.goto('/')
    await expect(shown(page)).toContainText('English')
  })
})

test('switching the language changes the copy, the controls, the credit and <html lang>, and is remembered', async ({ page }) => {
  await page.goto('/')
  await expect(field(page)).toBeVisible()
  await choose(page, 'ru')
  await expect(page.locator('h1')).toHaveText('Снег, который остаётся')
  await show(page, 'page')
  await expect(page.getByRole('button', { name: 'Светлая' })).toBeVisible()
  await expect(page.getByRole('complementary')).toHaveAttribute('aria-label', 'Песочница')
  await expect(page.getByRole('group', { name: 'Язык' })).toBeVisible()
  expect(await htmlLang(page)).toBe('ru')
  expect(await credit(page)).toBe('от Codelit')
  expect(await credit(page, 'foot')).toBe('от Codelit')
  // The code sample is code: it stays as it is.
  await show(page, 'code')
  await expect(page.getByTestId('snippet')).toContainText('<SeasonFx')

  // The Cyrillic subset is fetched because the text needs it, and the credit is set in it.
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Codelit Caveat') && f.unicodeRange.includes('400-45F') && f.status === 'loaded'))).toBe(true)

  await page.reload()
  await expect(shown(page)).toContainText('Русский')
  await expect(page.locator('h1')).toHaveText('Снег, который остаётся')
})

test('the picker works from the keyboard', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('combobox')
  await expect(search).toBeVisible()
  await search.focus()
  await page.keyboard.type('Deutsch')
  // The search runs after a short debounce: Enter picks the one option left.
  await expect(page.locator('.lang div[data-lang-code]')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page.locator('h1')).toHaveText('Schnee, der liegen bleibt')
  expect(await htmlLang(page)).toBe('de')
})

test('the field is the compact one: 2.75rem high, round flag, small type', async ({ page }) => {
  await page.goto('/')
  await expect(field(page)).toBeVisible()
  const look = await field(page).evaluate((el) => ({
    height: el.getBoundingClientRect().height,
    flag: getComputedStyle(el.querySelector('.lang-flag')!).borderRadius,
    size: getComputedStyle(el.querySelector('.language-text')!).fontSize
  }))
  expect(look.height).toBe(44)
  expect(look.flag).toBe('50%')
  expect(look.size).toBe('13.328px')
})

test('the Kazakh credit uses the extended Cyrillic subset', async ({ page }) => {
  await page.goto('/')
  await expect(field(page)).toBeVisible()
  await choose(page, 'kk')
  expect(await credit(page)).toBe('Codelit жасаған')
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Codelit Caveat') && f.unicodeRange.includes('492-4A5') && f.status === 'loaded'))).toBe(true)
})

for (const [width, scheme] of [[390, 'light'], [390, 'dark'], [1728, 'light'], [1728, 'dark']] as const) {
  test.describe(`${width}px, ${scheme}`, () => {
    test.use({ viewport: { width, height: 900 }, colorScheme: scheme })
    test('no language makes the page scroll sideways, and the placeholder and the picker are the same size', async ({ page }) => {
      // The placeholder is what shows before the SDK arrives: hold the script back and measure it.
      await page.route('**/langie/**', (route) => route.abort())
      await page.goto('/')
      const placeholder = await page.locator('.lang-field').boundingBox()
      await page.unroute('**/langie/**')
      await page.reload()
      await expect(field(page)).toBeVisible()
      const picker = await field(page).boundingBox()
      expect(placeholder).not.toBeNull()
      expect(Math.abs(picker!.height - placeholder!.height)).toBeLessThan(1)
      expect(Math.abs(picker!.width - placeholder!.width)).toBeLessThan(1)

      for (const code of CODES) {
        await choose(page, code)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow, code).toBeLessThanOrEqual(0)
      }
    })
  })
}
