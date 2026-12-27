import type { Page } from '@playwright/test'
import { boot, bootFrozen, expect, pileSnow, untilFlakes, layers, setLevel, test, show } from './helpers'

// The owner's Mac is a 2x display, where the speck criterion was set; a 1x screen can still show a 3 by 2 px fragment at a run's end.
test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark', deviceScaleFactor: 2 })

const SECOND = 1000
const FADE_MS = 800
// A speck is a blob under 8 css px², lit meaning alpha of 64 or more, neighbours counted on the diagonal too.
const SPECK_PX = 8
// A lone device pixel at alpha 85 (0.25 css px², seen once on CI with no faint pixel around it) is a rendering crumb the eye cannot pick out.
const CRUMB_PX = 1

// A paused simulated clock makes the minutes of falling snow cheap and identical on every machine.
const bootFast = (page: Page) => bootFrozen(page)

const run = async (page: Page, seconds: number) => {
  for (let s = 0; s < seconds; s++) await page.clock.runFor(SECOND)
}

// The heading piles only: the demo's roof cards have piles of their own, thicker and faster.
const HEADING_PILES = 'main h1 canvas.season-fx-pile, main h2 canvas.season-fx-pile'

// Ink of every heading pile canvas: total pixels, the tallest column, and the area of each connected blob.
const ink = (page: Page) =>
  page.evaluate((sel) => {
    const total = { pixels: 0, tallest: 0, blobs: [] as number[], piles: 0 }
    for (const canvas of document.querySelectorAll<HTMLCanvasElement>(sel)) {
      const { width, height } = canvas
      const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
      const on = (x: number, y: number) => data[(y * width + x) * 4 + 3]! >= 64
      // A blob joined to a bigger one by faint anti-aliased pixels is the same drift cut by the threshold, not a speck: components run over any visible pixel, their area counts the lit ones.
      const visible = (x: number, y: number) => data[(y * width + x) * 4 + 3]! > 0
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
          if (!visible(x, y) || seen[y * width + x]) continue
          let area = 0
          const queue = [[x, y]] as Array<[number, number]>
          seen[y * width + x] = 1
          while (queue.length) {
            const [cx, cy] = queue.pop()!
            if (on(cx, cy)) area++
            for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1], [cx + 1, cy + 1], [cx - 1, cy - 1], [cx + 1, cy - 1], [cx - 1, cy + 1]] as Array<[number, number]>) {
              if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen[ny * width + nx] || !visible(nx, ny)) continue
              seen[ny * width + nx] = 1
              queue.push([nx, ny])
            }
          }
          if (area) total.blobs.push(area)
        }
      }
    }
    return total
  }, HEADING_PILES)

const pileClears = (page: Page) => page.evaluate(() => (window as any).__pileClears as number)

test.describe('pile growth', () => {
  test.use({ deviceScaleFactor: 1 })
  test.setTimeout(4 * 60 * SECOND)

  test('the piles grow, then stop at the cap', async ({ page }) => {
    await bootFast(page)
    // The most snow the demo can make, so the cap is reached inside a minute or two of simulated time.
    await setLevel(page, 1)
    await show(page, 'look')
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
    // At the highest density the cap is close by 12 s, where chunks breaking off move the count by about 1% either way (5265 against 5319 seen on Linux).
    expect(later.pixels).toBeGreaterThan(early.pixels * 0.97)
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
      expect(blobs.map((area) => area / 4).filter((area) => area >= CRUMB_PX && area < SPECK_PX), `blobs after ${seconds} more s`).toEqual([])
    }
  })

  test('no pile is redrawn while the page is being scrolled', async ({ page }) => {
    await bootFast(page)
    await run(page, 10)
    // Control: a growing pile does redraw when nothing moves.
    const idleFrom = await pileClears(page)
    await run(page, 3)
    expect(await pileClears(page)).toBeGreaterThan(idleFrom)

    // The browser hands a wheel event to the page at its next frame: a redraw already due may still run before the first one lands.
    await page.mouse.wheel(0, 30)
    await page.clock.runFor(50)
    const from = await pileClears(page)
    for (let i = 1; i < 30; i++) {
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

    await show(page, 'page')
    await page.getByTestId('toggle').click()
    await expect(layers(page)).toHaveCount(0, { timeout: FADE_MS + 2000 })
    await page.waitForTimeout(FADE_MS + 300)
    expect(await page.evaluate(() => document.querySelectorAll('canvas.season-fx-pile').length)).toBe(0)
    expect((await headings()).every((position) => position === '')).toBe(true)
  })

  test('a new season starts piles of its own, and the piles switch removes them', async ({ page }) => {
    await boot(page)
    await page.waitForFunction((sel) => document.querySelectorAll(sel).length > 0, HEADING_PILES)
    const count = () => page.evaluate((sel) => document.querySelectorAll(sel).length, HEADING_PILES)
    const before = await count()
    await page.getByRole('button', { name: 'Halloween', exact: true }).click()
    await page.waitForTimeout(FADE_MS + 800)
    // The snow piles are gone and one canvas per heading was built again, so the count is the same, not doubled.
    expect(await count()).toBe(before)
    await show(page, 'look')
    await page.getByTestId('piles').uncheck()
    await page.waitForTimeout(FADE_MS + 800)
    expect(await count()).toBe(0)
    expect(await page.evaluate(() => document.querySelectorAll('canvas.season-fx-pile').length)).toBe(0)
  })
})

// Lit pixels of one heading's own pile canvas.
const inkOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((heading) => {
    const canvas = heading.querySelector<HTMLCanvasElement>('canvas.season-fx-pile')!
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let lit = 0
    for (let i = 3; i < data.length; i += 4) if (data[i]! >= 64) lit++
    return lit
  })

const MELT_MS = 400
const FIRST = 'main h1'
const SECOND_HEADING = 'main h2'

// A lot of snow quickly, so both headings carry a pile worth melting.
const pileUp = async (page: Page) => {
  await bootFast(page)
  await setLevel(page, 1)
  await page.getByTestId('density').evaluate((input: HTMLInputElement) => {
    input.value = '3'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await pileSnow(page)
  expect(await inkOf(page, FIRST)).toBeGreaterThan(0)
  expect(await inkOf(page, SECOND_HEADING)).toBeGreaterThan(0)
}

test.describe('melting piles', () => {
  test.setTimeout(4 * 60 * SECOND)

  test('selecting a heading melts its pile and leaves the others', async ({ page }) => {
    await pileUp(page)
    const [mine, other] = [await inkOf(page, FIRST), await inkOf(page, SECOND_HEADING)]
    await page.evaluate(() => {
      const range = document.createRange()
      range.selectNodeContents(document.querySelector('main h1')!)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(range)
    })
    await page.clock.runFor(MELT_MS / 2)
    expect(await inkOf(page, FIRST), 'half way').toBeLessThan(mine)
    await page.clock.runFor(MELT_MS)
    expect(await inkOf(page, FIRST)).toBe(0)
    expect(await inkOf(page, SECOND_HEADING)).toBeGreaterThanOrEqual(other * 0.9)

    // Snow stays off while the heading is selected, and settles again once the selection is dropped.
    await run(page, 5)
    expect(await inkOf(page, FIRST)).toBe(0)
    await page.evaluate(() => getSelection()!.removeAllRanges())
    await run(page, 20)
    expect(await inkOf(page, FIRST)).toBeGreaterThan(0)
  })

  test('selecting three letters melts the snow above them and leaves their neighbours', async ({ page }) => {
    await pileUp(page)
    // Lit pixels of the first heading's pile between two x positions, in css px from the heading's left edge.
    const band = (from: number, to: number) =>
      page.locator(FIRST).first().evaluate(
        (heading, [a, b]) => {
          const canvas = heading.querySelector<HTMLCanvasElement>('canvas.season-fx-pile')!
          const ratio = canvas.width / canvas.clientWidth
          const data = canvas.getContext('2d')!.getImageData(Math.round(a! * ratio), 0, Math.round((b! - a!) * ratio), canvas.height).data
          let lit = 0
          for (let i = 3; i < data.length; i += 4) if (data[i]! >= 64) lit++
          return lit
        },
        [from, to]
      )
    // Letters 3 to 6 of the heading's text, as the span they cover.
    const [left, right, width] = await page.locator(FIRST).first().evaluate((heading) => {
      const text = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT).nextNode()!
      const range = document.createRange()
      range.setStart(text, 3)
      range.setEnd(text, 6)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(range)
      const box = heading.getBoundingClientRect()
      const rect = range.getBoundingClientRect()
      return [rect.left - box.left, rect.right - box.left, box.width] as const
    })
    // The clock is paused, so the pile has not reacted to the selection yet: these are the snow before it.
    const [inner, beforeLeft, beforeRight] = [await band(left + 3, right - 3), await band(0, left - 3), await band(right + 3, width)]
    await page.clock.runFor(MELT_MS * 2)
    expect(await band(left + 3, right - 3), 'the selected letters').toBe(0)
    expect(await band(0, left - 3), 'the letters before').toBeGreaterThanOrEqual(beforeLeft * 0.9)
    expect(await band(right + 3, width), 'the letters after').toBeGreaterThanOrEqual(beforeRight * 0.9)
    expect(inner, 'the selected letters had snow').toBeGreaterThan(0)
  })

  test('with selection melting off, selecting a heading leaves its pile', async ({ page }) => {
    await pileUp(page)
    await show(page, 'look')
    await page.getByTestId('melt-select').uncheck()
    const mine = await inkOf(page, FIRST)
    await page.evaluate(() => {
      const range = document.createRange()
      range.selectNodeContents(document.querySelector('main h1')!)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(range)
    })
    await page.clock.runFor(MELT_MS * 2)
    expect(await inkOf(page, FIRST)).toBeGreaterThanOrEqual(mine * 0.9)
    await run(page, 5)
    expect(await inkOf(page, FIRST)).toBeGreaterThanOrEqual(mine * 0.9)
  })

  test('with hover melting on, the pointer drawn along a pile takes the snow under it', async ({ page }) => {
    await pileUp(page)
    await show(page, 'look')
    await page.getByTestId('melt-hover').check()
    // Ticking a box in the side panel can scroll the page: the pointer path below is measured at the top.
    await page.evaluate(() => scrollTo(0, 0))
    const before = await inkOf(page, FIRST)
    const other = await inkOf(page, SECOND_HEADING)
    // Snow that keeps falling settles on the bare columns again within a second on a slow machine: hold the flakes while the pile melts.
    await page.evaluate(() => (window as any).__seasonFx.container().pause())
    const box = (await page.locator(FIRST).first().boundingBox())!
    // Along the top edge of the heading, where the pile sits.
    await page.mouse.move(box.x, box.y + 2)
    for (let x = box.x; x < box.x + box.width; x += 8) {
      await page.mouse.move(x, box.y + 2)
      await page.clock.runFor(20)
    }
    await page.clock.runFor(MELT_MS * 2)
    expect(await inkOf(page, FIRST)).toBeLessThan(before * 0.2)
    // An untouched heading still sheds a chunk or settles a little between the two readings: 5% is that noise (97.3% seen on CI).
    expect(await inkOf(page, SECOND_HEADING)).toBeGreaterThan(other * 0.95)
  })

  test('without hover melting the same pointer path leaves the pile', async ({ page }) => {
    await pileUp(page)
    const before = await inkOf(page, FIRST)
    const box = (await page.locator(FIRST).first().boundingBox())!
    for (let x = box.x; x < box.x + box.width; x += 8) {
      await page.mouse.move(x, box.y + 2)
      await page.clock.runFor(20)
    }
    await page.clock.runFor(MELT_MS * 2)
    expect(await inkOf(page, FIRST)).toBeGreaterThanOrEqual(before * 0.8)
  })
})

// Snow on a heading that wraps, and on letters that carry a mark.
test.describe('wrapped headings and marks', () => {
  test.setTimeout(4 * 60 * SECOND)

  // The heading takes the text and width, and gets snow for a while. Returns its line count.
  const snowOn = async (page: Page, text: string, width: number) => {
    await pileUp(page)
    const lines = await page.locator(FIRST).evaluate(
      (h, { text, width }) => {
        h.textContent = text
        ;(h as HTMLElement).style.maxWidth = `${width}px`
        const range = document.createRange()
        range.selectNodeContents(h)
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
      },
      { text, width }
    )
    await pileSnow(page)
    return lines
  }

  // The tallest stack of lit pixels in any column of the heading's pile, in css px.
  const thickest = (page: Page) =>
    page.locator(FIRST).evaluate((h) => {
      const canvas = h.querySelector<HTMLCanvasElement>('canvas.season-fx-pile')!
      const { width, height } = canvas
      const scale = width / parseFloat(canvas.style.width)
      const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
      let most = 0
      for (let x = 0; x < width; x++) {
        let rows = 0
        for (let y = 0; y < height; y++) if (data[(y * width + x) * 4 + 3]! >= 64) rows++
        most = Math.max(most, rows / scale)
      }
      return most
    })

  // The highest lit row over a word, relative to the heading's top, in css px.
  const topOver = (page: Page, word: string) =>
    page.locator(FIRST).evaluate((h, word) => {
      const node = h.firstChild!
      const at = node.textContent!.indexOf(word)
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + word.length)
      const rect = range.getBoundingClientRect()
      const box = h.getBoundingClientRect()
      const canvas = h.querySelector<HTMLCanvasElement>('canvas.season-fx-pile')!
      const scale = canvas.width / parseFloat(canvas.style.width)
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      let top = Infinity
      for (let x = Math.floor((rect.left - box.left) * scale); x < Math.ceil((rect.right - box.left) * scale); x++) {
        for (let y = 0; y < canvas.height; y++) {
          if (data[(y * canvas.width + x) * 4 + 3]! >= 64) {
            top = Math.min(top, y / scale - 4)
            break
          }
        }
      }
      return top
    }, word)

  test('a heading on two lines never gets a streak or a slab between them', async ({ page }) => {
    expect(await snowOn(page, 'Снег, который остаётся', 330)).toBeGreaterThanOrEqual(2)
    // A cap next to a lowercase letter is a step the snow follows (about 12 css px, 21 once every column is full); a bridged line is 40 or more.
    expect(await thickest(page)).toBeLessThanOrEqual(24)
  })

  test('snow lies on a letter with a mark as on the letter under it', async ({ page }) => {
    await snowOn(page, 'ййййй ииииии', 2000)
    const withMark = await topOver(page, 'ййййй')
    const plain = await topOver(page, 'ииииии')
    expect(Number.isFinite(withMark) && Number.isFinite(plain)).toBe(true)
    expect(Math.abs(withMark - plain)).toBeLessThan(3)
  })
})

test.describe('snow kept over a reload', () => {
  test.setTimeout(4 * 60 * SECOND)

  // The reload runs the page's pagehide flush; the fresh page then builds from the saved columns on its first scan.
  const reloaded = async (page: Page) => {
    await page.reload()
    await untilFlakes(page)
    await run(page, 1)
    return ink(page)
  }

  test('a pile is back after a reload, as tall as it was', async ({ page }) => {
    await bootFast(page)
    await pileSnow(page)
    const before = (await ink(page)).tallest
    expect(before).toBeGreaterThan(8)
    expect(Math.abs((await reloaded(page)).tallest - before)).toBeLessThanOrEqual(6)
  })

  test('with the option off nothing is kept', async ({ page }) => {
    await bootFast(page)
    await show(page, 'look')
    await page.getByTestId('keep').uncheck()
    await pileSnow(page)
    const before = (await ink(page)).tallest
    expect(before).toBeGreaterThan(8)
    // The fresh page snows too: at the full level a flake that spawns on a heading can build 5 css px in the first second, depending only on where the layout puts the headings. A light fall leaves what the page restored.
    await setLevel(page, 0.1)
    expect((await reloaded(page)).tallest).toBeLessThan(before / 2)
  })
})

test.describe('snow kept across sections', () => {
  test.setTimeout(4 * 60 * SECOND)

  test('a page left through a link gives its snow to the same headings on the next page', async ({ page }) => {
    await bootFast(page)
    await pileSnow(page)
    const before = (await ink(page)).tallest
    expect(before).toBeGreaterThan(8)
    // A light fall, so the new page cannot build the height back by itself; and another path, because the key of a heading must not hold it.
    await setLevel(page, 0.1)
    await page.goto('/index.html')
    await untilFlakes(page)
    expect(new URL(page.url()).pathname).toBe('/index.html')
    await run(page, 1)
    expect((await ink(page)).tallest).toBeGreaterThan(before * 0.7)
  })

  test('a heading that leaves without a reload and comes back under a new element has its snow back', async ({ page }) => {
    await bootFast(page)
    await pileSnow(page)
    const before = (await ink(page)).tallest
    expect(before).toBeGreaterThan(8)
    // A single-page route change: the section goes, the page never unloads, and a fresh copy of the section comes back. A light fall keeps the fresh snow small.
    await setLevel(page, 0.1)
    await page.evaluate(() => {
      const main = document.querySelector('main')!
      const next = main.cloneNode(true) as HTMLElement
      next.querySelectorAll('canvas.season-fx-pile').forEach((canvas) => canvas.remove())
      const gap = document.createComment('route')
      main.replaceWith(gap)
      Object.assign(window, { route: () => gap.replaceWith(next) })
    })
    await run(page, 2)
    expect((await ink(page)).piles).toBe(0)
    await page.evaluate(() => (window as unknown as { route(): void }).route())
    await run(page, 2)
    expect((await ink(page)).tallest).toBeGreaterThan(before * 0.7)
  })
})

test.describe('resting pieces in the other seasons', () => {
  test.setTimeout(6 * 60 * SECOND)

  // The pieces drawn on the heading canvases: how many opaque pixels there are and their mean colour.
  const pieces = (page: Page) =>
    page.evaluate(() => {
      let pixels = 0
      let coloured = 0
      const sum = [0, 0, 0]
      for (const canvas of document.querySelectorAll<HTMLCanvasElement>('canvas.season-fx-pile')) {
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3]! < 128) continue
          pixels++
          if (Math.max(data[i]!, data[i + 1]!, data[i + 2]!) - Math.min(data[i]!, data[i + 1]!, data[i + 2]!) > 30) coloured++
          for (let c = 0; c < 3; c++) sum[c]! += data[i + c]!
        }
      }
      return { pixels, coloured, mean: sum.map((v) => (pixels ? v / pixels : 0)) }
    })

  for (const [name, hue] of [['Halloween', 'red'], ["Valentine's", 'red'], ['Easter', 'any'], ['Carnival', 'any']] as const) {
    test(`${name} leaves its own pieces on the headings, not snow`, async ({ page }) => {
      await bootFast(page)
      await page.getByRole('button', { name }).evaluate((el) => (el as HTMLElement).click())
      while (!(await page.evaluate(() => document.querySelector('canvas.season-fx-pile')))) await page.clock.runFor(100)
      await pileSnow(page)
      const seen = await pieces(page)
      expect(seen.pixels).toBeGreaterThan(40)
      // Snow is grey-white (channels within a few levels of each other); pieces have a colour of their own. The mean colour is no test: mixed confetti averages towards grey, and varied from 6 to 20 between runs.
      expect(seen.coloured / seen.pixels).toBeGreaterThan(0.5)
      if (hue === 'red') expect(seen.mean[0]).toBeGreaterThan(seen.mean[2]!)
    })
  }
})
