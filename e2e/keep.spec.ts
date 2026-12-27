import type { Page } from '@playwright/test'
import { bootFrozen, expect, pileSnow, test, untilFlakes } from './helpers'

// Piled snow is kept for the session: after a reload it must be back on the heading it was on, in every theme and width.
test.setTimeout(4 * 60 * 1000)
// A few px: the canvas reaches this far above its heading.
const TOLERANCE = 4

// Each pile canvas against its own heading or card, and the lit pixels of the first heading's canvas.
const piles = (page: Page) =>
  page.evaluate(() => {
    const lit = (c: HTMLCanvasElement) => {
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 3; i < data.length; i += 4) if (data[i]! >= 64) n++
      return n
    }
    const all = [...document.querySelectorAll<HTMLCanvasElement>('canvas.season-fx-pile')]
    return {
      stray: all.filter((c) => !c.parentElement!.matches('main h1, main h2, .roof-card')).length,
      // How far a canvas sits from the top edge of its own heading (it reaches PILE_CAP above it, a roof more).
      off: all.map((c) => Math.abs(c.parentElement!.getBoundingClientRect().top - c.getBoundingClientRect().top - (c.parentElement!.matches('.roof-card') ? 10 : 4))),
      h1: lit(document.querySelector<HTMLCanvasElement>('main h1 canvas.season-fx-pile')!)
    }
  })

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [990, 1290]) {
    test.describe(`${scheme} ${width}px`, () => {
      test.use({ colorScheme: scheme, viewport: { width, height: 800 }, locale: 'ru-RU' })

      test('the piles are on their headings, and back there after a reload', async ({ page }) => {
        await bootFrozen(page)
        await pileSnow(page, 'main h1, main h2, .roof-card')
        const before = await piles(page)
        expect(before.h1).toBeGreaterThan(200)
        expect(before.stray).toBe(0)
        before.off.forEach((off) => expect(off).toBeLessThanOrEqual(TOLERANCE))

        await page.reload()
        await untilFlakes(page)
        for (let s = 0; s < 3; s++) await page.clock.runFor(1000)
        const after = await piles(page)
        expect(after.stray).toBe(0)
        after.off.forEach((off) => expect(off).toBeLessThanOrEqual(TOLERANCE))
        // The snow kept is the snow back: most of it, allowing for what melts or sheds while the page loads.
        expect(after.h1).toBeGreaterThan(before.h1 * 0.7)
      })
    })
  }
}
