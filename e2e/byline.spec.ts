import { boot, expect, test } from './helpers'

// The longest title is Russian or English depending on the font, so both are checked.
for (const locale of ['ru-RU', 'en-US']) {
  test.describe(locale, () => {
    test.use({ locale })

    const read = (page: import('@playwright/test').Page) =>
      page.evaluate(() => {
        const h1 = document.querySelector('main h1')!
        // Text only: the pile canvas inside the heading is a box too.
        const range = document.createRange()
        range.selectNodeContents([...h1.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).at(-1)!)
        const lines = [...range.getClientRects()]
        const last = lines[lines.length - 1]!
        const byline = document.querySelector('.title codelit-credit')!.getBoundingClientRect()
        return { lastRight: last.right, lastTop: last.top, lastBottom: last.bottom, byline: byline.toJSON(), h1: h1.getBoundingClientRect().toJSON() }
      })

    test('on a wide screen the byline sits right of the last line of the title, on its line', async ({ page }) => {
      await page.setViewportSize({ width: 1290, height: 800 })
      await boot(page)
      await page.waitForFunction(() => document.querySelector('.title codelit-credit')?.shadowRoot?.querySelector('span'))
      // The title's width depends on the machine's fonts, and a byline that does not fit wraps by design: size the title so it fits anywhere.
      await page.locator('main h1').evaluate((h1) => (h1.style.fontSize = '2.6rem'))
      const m = await read(page)
      const note = JSON.stringify(m)
      expect(m.byline.left, note).toBeGreaterThanOrEqual(m.lastRight - 1)
      const middle = m.byline.top + m.byline.height / 2
      expect(middle, note).toBeGreaterThan(m.lastTop)
      expect(middle, note).toBeLessThan(m.lastBottom)
    })

    test('on a phone it follows a short last line, or wraps under the title, and never covers the text', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 800 })
      await boot(page)
      await page.waitForFunction(() => document.querySelector('.title codelit-credit')?.shadowRoot?.querySelector('span'))
      const m = await read(page)
      const after = m.byline.left >= m.lastRight - 1
      // Boxes overlap a little at this line height, so "below" means starting under the middle of the last line.
      const below = m.byline.top > (m.lastTop + m.lastBottom) / 2
      expect(after || below, JSON.stringify(m)).toBe(true)
      expect(m.byline.right, JSON.stringify(m)).toBeLessThanOrEqual(390)
    })
  })
}
