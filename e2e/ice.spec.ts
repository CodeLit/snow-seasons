import type { Page } from '@playwright/test'
import { bootFrozen, expect, pileSnow, show, snowSpot, test } from './helpers'

// Tall on purpose: the snow only builds on what is on screen, and a wider font wraps the headings and pushes the roof cards below an 800 px fold.
// Only the h1 and the roof cards are snowed: the flakes are few, and spread over every heading none of them might get a pile.
test.use({ viewport: { width: 1280, height: 1400 } })
test.setTimeout(3 * 60 * 1000)

type Rgb = [number, number, number]

// Everything that lies or falls as snow is one colour per page: pale ice on white, white on the demo's blue, near-white on a dark page.
// The flakes in the air are not in this list: they keep the sky blue.
const PAGES: [string, Rgb][] = [
  ['#ffffff', [207, 230, 249]],
  ['#a9c8e8', [255, 255, 255]],
  ['#1a1a2e', [248, 250, 252]]
]

// The most common opaque colour over every canvas the selector matches (a heading or card that is down the page, or whose snow is thin, does not matter).
const inkOf = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) => {
    const seen = new Map<string, number>()
    for (const el of els) {
      const canvas = (el instanceof HTMLCanvasElement ? el : el.querySelector('canvas.season-fx-pile')) as HTMLCanvasElement | null
      if (!canvas) continue
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      for (let i = 0; i < data.length; i += 4) if (data[i + 3]! >= 250) seen.set(`${data[i]},${data[i + 1]},${data[i + 2]}`, (seen.get(`${data[i]},${data[i + 1]},${data[i + 2]}`) ?? 0) + 1)
    }
    const [best] = [...seen.entries()].sort((a, b) => b[1] - a[1])
    return best ? (best[0].split(',').map(Number) as Rgb) : null
  })

for (const [color, ice] of PAGES) {
  test(`on ${color} the heading piles, roofs, falling chunks and snowballs are all ${ice.join(',')}`, async ({ page }) => {
    await bootFrozen(page)
    // A late font changes the headings' size, and the scan then rebuilds their piles empty: settle the layout before any snow is laid.
    await page.evaluate(() => document.fonts.ready)
    await page.clock.runFor(2000)
    await show(page, 'page')
    await page.getByTestId('bg-custom').fill(color)
    await page.evaluate(() => {
      ;(window as any).__chunkFills = []
      new MutationObserver((records) => {
        for (const record of records) for (const node of record.addedNodes) if ((node as HTMLElement).classList?.contains('season-fx-chunk')) (window as any).__chunkFills.push(getComputedStyle(node as HTMLElement).backgroundColor)
      }).observe(document.body, { childList: true, subtree: true })
    })
    await pileSnow(page, 'main h1, .roof-card', 14)

    expect(await inkOf(page, 'main h1')).toEqual(ice)
    expect(await inkOf(page, '.roof-card')).toEqual(ice)

    // A chunk breaks off a full roof every few seconds of page time.
    const chunks = () => page.evaluate(() => (window as any).__chunkFills as string[])
    for (let s = 0; s < 120 && !(await chunks()).length; s++) await page.clock.runFor(500)
    expect(await chunks()).toContain(`rgb(${ice.join(', ')})`)

    // A ball scooped from the pile under the pointer.
    await pileSnow(page, 'main h1, .roof-card', 6)
    const spot = await snowSpot(page, 'main h1')
    await page.mouse.move(spot.x, spot.y)
    await page.mouse.down()
    await page.mouse.move(spot.x + 40, spot.y - 60)
    await page.clock.runFor(32)
    expect(await inkOf(page, 'canvas.season-fx-balls')).toEqual(ice)
    await page.mouse.up()
  })
}
