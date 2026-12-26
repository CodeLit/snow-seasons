import { expect, test } from './helpers'
import type { Page } from '@playwright/test'

const credit = (page: Page, variant = 'byline') =>
  page.locator(`codelit-credit[variant="${variant}"]`).evaluate((host) => host.shadowRoot!.querySelector('span')!.textContent!.replace(/\s+/g, ' ').trim())
const htmlLang = (page: Page) => page.evaluate(() => document.documentElement.lang)
const picker = (page: Page) => page.getByTestId('lang')

test('the demo reads the browser language, English by default, and the credit follows', async ({ page }) => {
  await page.goto('/')
  await expect(picker(page)).toHaveValue('en')
  await expect(page.locator('h1')).toHaveText('Snow that sticks')
  expect(await htmlLang(page)).toBe('en')
  expect(await credit(page)).toBe('by Codelit')
})

test.describe('a Japanese browser', () => {
  test.use({ locale: 'ja-JP' })
  test('opens in Japanese, credit included', async ({ page }) => {
    await page.goto('/')
    await expect(picker(page)).toHaveValue('ja')
    await expect(page.locator('h1')).toHaveText('積もる雪')
    expect(await credit(page, 'foot')).toBe('Codelit 制作')
  })
})

test.describe('a browser in a language the demo lacks', () => {
  test.use({ locale: 'ar-EG' })
  test('opens in English', async ({ page }) => {
    await page.goto('/')
    await expect(picker(page)).toHaveValue('en')
  })
})

test('switching the language changes the copy, the controls, the credit and <html lang>, and is remembered', async ({ page }) => {
  await page.goto('/')
  await picker(page).selectOption('ru')
  await expect(page.locator('h1')).toHaveText('Снег, который остаётся')
  await expect(page.getByRole('button', { name: 'Светлая' })).toBeVisible()
  await expect(page.getByRole('complementary')).toHaveAttribute('aria-label', 'Песочница')
  expect(await htmlLang(page)).toBe('ru')
  expect(await credit(page)).toBe('от Codelit')
  expect(await credit(page, 'foot')).toBe('от Codelit')
  // The code sample is code: it stays as it is.
  await expect(page.getByTestId('snippet')).toContainText('<SeasonFx')

  // The Cyrillic subset is fetched because the text needs it, and the credit is set in it.
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Codelit Caveat') && f.unicodeRange.includes('400-45F') && f.status === 'loaded'))).toBe(true)

  await page.reload()
  await expect(picker(page)).toHaveValue('ru')
  await expect(page.locator('h1')).toHaveText('Снег, который остаётся')
})

test('the Kazakh credit uses the extended Cyrillic subset', async ({ page }) => {
  await page.goto('/')
  await picker(page).selectOption('kk')
  expect(await credit(page)).toBe('Codelit жасаған')
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Codelit Caveat') && f.unicodeRange.includes('492-4A5') && f.status === 'loaded'))).toBe(true)
})

test.describe('at phone width', () => {
  test.use({ viewport: { width: 390, height: 800 } })
  test('no language makes the page scroll sideways', async ({ page }) => {
    await page.goto('/')
    const codes = await picker(page).locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value))
    expect(codes).toHaveLength(12)
    for (const code of codes) {
      await picker(page).selectOption(code)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, code).toBeLessThanOrEqual(0)
    }
  })
})
