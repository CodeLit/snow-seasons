import type { Page } from '@playwright/test'
import { bootFrozen, expect, pileSnow, snowSpot, test } from './helpers'

test.setTimeout(3 * 60 * 1000)

// A full-screen sheet over the page: the snow layer's canvases sit under it, so the pile below is not what the finger sees.
const coverPage = (page: Page) =>
  page.evaluate(() => {
    const sheet = document.createElement('div')
    sheet.id = 'sheet'
    sheet.style.cssText = 'position:fixed;inset:0;z-index:100;overflow:auto;background:#fff'
    sheet.innerHTML = '<div style="height:3000px"></div>'
    document.body.append(sheet)
  })

// The finger rests before it lifts, so the page does not fling on after the swipe.
const swipeUp = async (page: Page, from: { x: number; y: number }, distance: number) => {
  const cdp = await page.context().newCDPSession(page)
  const start = Date.now() / 1000
  const touch = (type: string, y: number | undefined, at: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, timestamp: start + at, touchPoints: y === undefined ? [] : [{ x: from.x, y }] })
  await touch('touchStart', from.y, 0)
  for (let step = 1; step <= 10; step++) await touch('touchMove', from.y - (distance * step) / 10, step * 0.016)
  await touch('touchEnd', undefined, 1)
}

const toTop = async (page: Page) => {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
}

// Points in the middle of the heading's letters: the ink of each glyph is found by drawing it on a scratch canvas.
const letterSpots = (page: Page, count: number) =>
  page.locator('main h1').evaluate((h1, count) => {
    const style = getComputedStyle(h1)
    const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT)
    const node = walker.nextNode() as Text
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const spots: { x: number; y: number }[] = []
    for (let i = 0; i < node.length && spots.length < count; i++) {
      if (!node.data[i]!.trim()) continue
      const range = document.createRange()
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const rect = range.getBoundingClientRect()
      const pad = 4
      ctx.canvas.width = Math.ceil(rect.width) + 2 * pad
      ctx.canvas.height = Math.ceil(rect.height) + 2 * pad
      ctx.font = style.font
      ctx.fillText(node.data[i]!, pad, pad + ctx.measureText(node.data[i]!).fontBoundingBoxAscent)
      const data = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data
      const ink = (x: number, y: number) => data[(y * ctx.canvas.width + x) * 4 + 3]! > 128
      const rows = [...Array(ctx.canvas.height).keys()].filter((y) => [...Array(ctx.canvas.width).keys()].some((x) => ink(x, y)))
      const y = Math.floor((rows[0]! + rows.at(-1)!) / 2)
      const xs = [...Array(ctx.canvas.width).keys()].filter((x) => ink(x, y))
      if (xs.length < 5) continue
      spots.push({ x: rect.left - pad + (xs[0]! + xs.at(-1)!) / 2 + 0.5, y: rect.top - pad + y + 0.5 })
    }
    return spots
  }, count)

test.describe('on a touch phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })

  test('a swipe that starts over snow hidden behind a scrolling sheet scrolls the sheet', async ({ page }) => {
    await bootFrozen(page)
    await pileSnow(page, 'main h1', 14)
    const spot = await snowSpot(page, 'main h1')
    await coverPage(page)

    await swipeUp(page, spot, 150)

    await expect.poll(() => page.locator('#sheet').evaluate((el) => el.scrollTop)).toBeGreaterThan(50)
  })

  test('a swipe that starts on the letters of the heading scrolls the page, one that starts on its snow takes the snow', async ({ page }) => {
    await bootFrozen(page)
    await pileSnow(page, 'main h1', 14)
    const spots = await letterSpots(page, 8)
    expect(spots).toHaveLength(8)

    for (const spot of spots) {
      await toTop(page)
      await swipeUp(page, spot, 120)
      await expect.poll(() => page.evaluate(() => window.scrollY), { message: `swipe at ${spot.x},${spot.y}` }).toBeGreaterThan(40)
    }
    expect(await page.locator('canvas.season-fx-balls').count()).toBe(0)

    await toTop(page)
    await swipeUp(page, await snowSpot(page, 'main h1'), 120)
    await page.clock.runFor(32)

    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect(await page.locator('canvas.season-fx-balls').count()).toBe(1)
  })
})

test.describe('with a mouse', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('a press over snow hidden behind a sheet takes none of it', async ({ page }) => {
    await bootFrozen(page)
    await pileSnow(page, 'main h1', 14)
    const spot = await snowSpot(page, 'main h1')
    await coverPage(page)

    await page.mouse.move(spot.x, spot.y)
    await page.mouse.down()
    await page.mouse.move(spot.x + 40, spot.y - 60)
    await page.clock.runFor(32)
    await page.mouse.up()

    expect(await page.locator('canvas.season-fx-balls').count()).toBe(0)
  })

  test('a selection that starts on the top of the h1 letters selects the text', async ({ page }) => {
    await bootFrozen(page)
    await pileSnow(page, 'main h1', 14)
    // A few px under the fullest column of snow: on the top of the letters, where a press selects text.
    const spot = await page.locator('main h1').evaluate((h1) => {
      const canvas = h1.querySelector<HTMLCanvasElement>('canvas.season-fx-pile')!
      const { width, height } = canvas
      const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
      let best = { x: 0, y: 0, n: 0 }
      for (let x = 0; x < width; x++) {
        let n = 0
        let top = -1
        for (let y = 0; y < height; y++) {
          if (data[(y * width + x) * 4 + 3]! < 128) continue
          n++
          if (top < 0) top = y
        }
        if (n > best.n) best = { x, y: top + n, n }
      }
      const rect = canvas.getBoundingClientRect()
      const k = rect.width / width
      return { x: rect.left + (best.x + 0.5) * k, y: rect.top + best.y * k + 5 }
    })
    const box = (await page.locator('main h1').boundingBox())!
    const toward = spot.x < box.x + box.width / 2 ? 120 : -120

    await page.mouse.move(spot.x, spot.y)
    await page.mouse.down()
    await page.mouse.move(spot.x + toward, spot.y, { steps: 6 })
    await page.mouse.up()

    expect(await page.evaluate(() => getSelection()!.toString().trim().length)).toBeGreaterThan(2)
  })
})
