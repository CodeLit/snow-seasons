import type { Page } from '@playwright/test'
import { boot, expect, layers, setLevel, test } from './helpers'

// The owner's Mac is a 2x display, where the speck criterion was set; a 1x screen can still show a 3 by 2 px fragment at a run's end.
test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark', deviceScaleFactor: 2 })

const SECOND = 1000
const FADE_MS = 800
// A speck is a blob under 8 css px², lit meaning alpha of 64 or more, neighbours counted on the diagonal too.
const SPECK_PX = 8

// A simulated clock makes the minutes of falling snow cheap; the pile code reads performance.now and rAF, which it fakes.
const bootFast = async (page: Page) => {
  await page.clock.install()
  await page.goto('/')
  await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0, undefined, { polling: 50 })
}

const run = async (page: Page, seconds: number) => {
  for (let s = 0; s < seconds; s++) await page.clock.runFor(SECOND)
}

// Ink of every pile canvas: total pixels, the tallest column, and the area of each connected blob.
const ink = (page: Page) =>
  page.evaluate(() => {
    const total = { pixels: 0, tallest: 0, blobs: [] as number[], piles: 0 }
    for (const canvas of document.querySelectorAll<HTMLCanvasElement>('canvas.season-fx-pile')) {
      const { width, height } = canvas
      const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
      const on = (x: number, y: number) => data[(y * width + x) * 4 + 3]! >= 64
      const seen = new Uint8Array(width * height)
      total.piles++
      for (let x = 0; x < width; x++) {
        let rows = 0
        for (let y = 0; y < height; y++) if (on(x, y)) rows++
        total.pixels += rows
        total.tallest = Math.max(total.tallest, rows)
      }
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (!on(x, y) || seen[y * width + x]) continue
          let area = 0
          const queue = [[x, y]] as Array<[number, number]>
          seen[y * width + x] = 1
          while (queue.length) {
            const [cx, cy] = queue.pop()!
            area++
            for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1], [cx + 1, cy + 1], [cx - 1, cy - 1], [cx + 1, cy - 1], [cx - 1, cy + 1]] as Array<[number, number]>) {
              if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen[ny * width + nx] || !on(nx, ny)) continue
              seen[ny * width + nx] = 1
              queue.push([nx, ny])
            }
          }
          total.blobs.push(area)
        }
      }
    }
    return total
  })

const pileClears = (page: Page) => page.evaluate(() => (window as any).__pileClears as number)

test.describe('pile growth', () => {
  test.use({ deviceScaleFactor: 1 })
  test.setTimeout(4 * 60 * SECOND)

  test('the piles grow, then stop at the cap', async ({ page }) => {
    await bootFast(page)
    // The most snow the demo can make, so the cap is reached inside a minute or two of simulated time.
    await setLevel(page, 1)
    await page.getByTestId('density').evaluate((input: HTMLInputElement) => {
      input.value = '3'
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await page.clock.runFor(2000)
    await run(page, 10)
    const early = await ink(page)
    await run(page, 50)
    const later = await ink(page)
    await run(page, 40)
    const last = await ink(page)

    expect(early.piles).toBeGreaterThan(0)
    expect(later.pixels).toBeGreaterThan(early.pixels)
    expect(last.pixels).toBeLessThan(later.pixels * 1.1)
    expect(last.tallest).toBeGreaterThan(1)
  })
})

test.describe('snow on headings', () => {
  test.setTimeout(4 * 60 * SECOND)
  test('no isolated specks, at any time while it grows', async ({ page }) => {
    await bootFast(page)
    for (const seconds of [8, 12, 20, 30]) {
      await run(page, seconds)
      const { blobs } = await ink(page)
      expect(blobs.map((area) => area / 4).filter((area) => area < SPECK_PX), `blobs after ${seconds} more s`).toEqual([])
    }
  })

  test('no pile is redrawn while the page is being scrolled', async ({ page }) => {
    await bootFast(page)
    await run(page, 10)
    // Control: a growing pile does redraw when nothing moves.
    const idleFrom = await pileClears(page)
    await run(page, 3)
    expect(await pileClears(page)).toBeGreaterThan(idleFrom)

    const from = await pileClears(page)
    for (let i = 0; i < 30; i++) {
      await page.mouse.wheel(0, i % 2 ? -30 : 30)
      await page.clock.runFor(50)
    }
    expect(await pileClears(page)).toBe(from)
  })

  test('headings with no size or no display raise nothing', async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => message.type() !== 'log' && /pile|canvas|heading/i.test(message.text()) && problems.push(message.text()))
    await boot(page)
    await page.evaluate(() => {
      const main = document.querySelector('main')!
      const zero = Object.assign(document.createElement('h2'), { textContent: 'Zero' })
      zero.style.cssText = 'width:0;height:0;overflow:hidden;margin:0;padding:0'
      const hidden = Object.assign(document.createElement('h2'), { textContent: 'Hidden' })
      hidden.style.display = 'none'
      const empty = document.createElement('h2')
      main.append(zero, hidden, empty)
      setTimeout(() => (hidden.style.display = ''), 700)
      setTimeout(() => (hidden.style.display = 'none'), 1400)
    })
    await page.waitForTimeout(2500)
    expect(problems).toEqual([])
    expect(await page.evaluate(() => document.querySelectorAll('canvas.season-fx-pile').length)).toBeGreaterThan(0)
  })

  test('switching the effect off removes every pile and leaves the headings as they were', async ({ page }) => {
    await boot(page)
    await page.waitForFunction(() => document.querySelectorAll('canvas.season-fx-pile').length > 0)
    const headings = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main h1, main h2')].map((el) => el.style.position))
    expect((await headings()).some((position) => position === 'relative')).toBe(true)

    await page.getByTestId('toggle').click()
    await expect(layers(page)).toHaveCount(0, { timeout: FADE_MS + 2000 })
    await page.waitForTimeout(FADE_MS + 300)
    expect(await page.evaluate(() => document.querySelectorAll('canvas.season-fx-pile').length)).toBe(0)
    expect((await headings()).every((position) => position === '')).toBe(true)
  })

  test('leaving Christmas removes the piles too', async ({ page }) => {
    await boot(page)
    await page.waitForFunction(() => document.querySelectorAll('canvas.season-fx-pile').length > 0)
    await page.getByRole('button', { name: 'Halloween', exact: true }).click()
    await page.waitForTimeout(FADE_MS + 800)
    expect(await page.evaluate(() => document.querySelectorAll('canvas.season-fx-pile').length)).toBe(0)
  })
})
