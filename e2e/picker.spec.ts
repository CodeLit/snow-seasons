import { boot, expect, test } from './helpers'

// Russian has the longest label (name plus the English one in brackets).
test.use({ locale: 'ru-RU' })

// The header row holds two icon links and the language picker; none of it may run off the screen, and the label stops before the chevron.
for (const width of [320, 390, 768, 990, 1290, 1440]) {
  test(`the language picker fits the screen at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await boot(page)
    const picker = page.locator('.lang .multiselect')
    await expect(picker).toBeVisible()
    const box = (await picker.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

    const label = (await page.locator('.lang .multiselect-single-label .language-text').boundingBox())!
    const caret = (await page.locator('.lang .multiselect-caret').boundingBox())!
    expect(label.x + label.width).toBeLessThanOrEqual(caret.x)
  })
}
