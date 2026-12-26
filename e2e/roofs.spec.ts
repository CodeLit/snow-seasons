import type { Page } from '@playwright/test'
import { expect, test } from './helpers'

test.use({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark', deviceScaleFactor: 2 })
test.setTimeout(5 * 60 * 1000)

const SECOND = 1000
const RATIO = 2
// The card's own radius in the demo stylesheet.
const RADIUS = 18

const bootFast = async (page: Page) => {
  await page.clock.install()
  await page.goto('/')
  await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0, undefined, { polling: 50 })
  await page.evaluate(() => {
    ;(window as any).__chunks = 0
    new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if ((node as HTMLElement).classList?.contains('season-fx-chunk') && (node as HTMLElement).closest('.roof-card')) (window as any).__chunks++
    }).observe(document.body, { childList: true, subtree: true })
  })
}

const run = async (page: Page, seconds: number) => {
  for (let s = 0; s < seconds; s++) await page.clock.runFor(SECOND)
}

// Every card's roof canvas: for each column (css px) the first lit row, or -1; and the mean lit rows per column across the card (css px), so cards of any width compare.
// The cards do not get the same snow: a heading above catches the flakes over its text, so a roof under text builds up slower than one in the open.
const roofs = (page: Page) =>
  page.locator('.roof-card').evaluateAll((cards) =>
    cards.map((card) => {
      const canvas = card.querySelector<HTMLCanvasElement>('canvas.season-fx-pile')!
      const { width, height } = canvas
      const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
      const tops: number[] = []
      let lit = 0
      for (let x = 0; x < width; x++) {
        let top = -1
        for (let y = 0; y < height; y++) {
          if (data[(y * width + x) * 4 + 3]! < 64) continue
          lit++
          if (top < 0) top = y
        }
        tops.push(top)
      }
      return { tops, width, mean: lit / width / 2 }
    })
  )

// Lit pixels over all the roofs.
const roofsLit = (page: Page) =>
  page.evaluate(() => {
    let lit = 0
    for (const canvas of document.querySelectorAll<HTMLCanvasElement>('.roof-card canvas.season-fx-pile')) {
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      for (let i = 3; i < data.length; i += 4) if (data[i]! >= 64) lit++
    }
    return lit
  })

test('every roof builds up, the one under a heading slower than the one in the open', async ({ page }) => {
  await bootFast(page)
  await run(page, 4)
  const early = await roofs(page)
  await run(page, 26)
  const late = await roofs(page)
  expect(late).toHaveLength(3)
  late.forEach(({ mean }, i) => {
    expect(mean).toBeGreaterThan(early[i]!.mean + 1)
    // Thirty seconds in, even the shadowed card (the slowest, 3.3 on Linux) carries two css px of snow on average.
    expect(mean).toBeGreaterThanOrEqual(2)
  })
})

test('every roof follows the rounded corner and hangs over the edge', async ({ page }) => {
  await bootFast(page)
  // A heading right above a card catches the flakes over its letters, so one end of a card can stay bare for minutes (an R over the left corner, say).
  // The corner and the overhang are the last places a slow roof fills: wait until every card has snow on both at one of its ends.
  const ends = ({ tops }: { tops: number[] }) => [tops, [...tops].reverse()]
  const filled = (tops: number[]) => tops[(3 + 2) * RATIO]! >= 0 && tops.slice(0, 2 * RATIO).some((top) => top >= 0)
  let cards = await roofs(page)
  for (let s = 0; s < 300 && !cards.every((card) => ends(card).some(filled)); s += 10) {
    await run(page, 10)
    cards = await roofs(page)
  }
  for (const card of cards) {
    const tops = ends(card).find(filled)
    expect(tops, 'snow on the corner and the overhang at one end').toBeDefined()
    // The highest snow of the card stands for the middle: a chunk may have just come off the very middle column.
    const highest = Math.min(...tops!.filter((top) => top >= 0)) / RATIO
    const corner = tops![(3 + 2) * RATIO]! / RATIO
    // Two css px into the card the edge of a box with an 18 px radius is about 10 px lower than at the middle.
    expect(corner - highest).toBeGreaterThan(RADIUS / 3)
  }
})

test('a chunk breaks off a full roof, one at a time, and the roof is thinner after', async ({ page }) => {
  await bootFast(page)
  await run(page, 60)
  // No new snow while the chunk is measured.
  await page.evaluate(() => (window as any).__seasonFx.container().pause())
  const chunks = () => page.evaluate(() => (window as any).__chunks as number)
  const first = await chunks()
  let before = await roofsLit(page)
  let seen = 0
  for (let s = 0; s < 120 && !seen; s++) {
    before = await roofsLit(page)
    await page.clock.runFor(SECOND)
    seen = (await chunks()) - first
    const flying = await page.locator('.roof-card .season-fx-chunk').count()
    expect(flying).toBeLessThanOrEqual(3)
    for (const card of await page.locator('.roof-card').all()) expect(await card.locator('.season-fx-chunk').count()).toBeLessThanOrEqual(1)
  }
  expect(seen).toBeGreaterThan(0)
  expect(await roofsLit(page)).toBeLessThan(before)
  // It falls, then it is gone: no chunk is left behind.
  await expect(page.locator('.season-fx-chunk')).toHaveCount(0, { timeout: 5000 })
})
