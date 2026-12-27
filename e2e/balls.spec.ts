import type { Page } from '@playwright/test'
import { bootFrozen, expect, setLevel, test } from './helpers'

test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
test.setTimeout(4 * 60 * 1000)

const MAX_DIAMETER = 72
const SLOP = 6

const run = async (page: Page, ms: number, step = 16) => {
  for (let t = 0; t < ms; t += step) await page.clock.runFor(step)
}

// A lot of snow quickly, so both headings carry a pile to scoop from.
const pileUp = async (page: Page, prepare?: () => Promise<unknown>) => {
  await bootFrozen(page)
  await prepare?.()
  await setLevel(page, 1)
  await page.getByTestId('density').evaluate((input: HTMLInputElement) => {
    input.value = '3'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  for (let s = 0; s < 40; s++) await page.clock.runFor(1000)
}

// A point on the snow of a heading: the top of its fullest column, in viewport px.
const snowSpot = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((heading) => {
    const canvas = heading.querySelector<HTMLCanvasElement>('canvas.season-fx-pile')!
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
      if (n > best.n) best = { x, y: top, n }
    }
    const rect = canvas.getBoundingClientRect()
    const k = rect.width / width
    return { x: rect.left + (best.x + 0.5) * k, y: rect.top + (best.y + 2) * k }
  })

const inkOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((heading) => {
    const canvas = heading.querySelector<HTMLCanvasElement>('canvas.season-fx-pile')!
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let lit = 0
    for (let i = 3; i < data.length; i += 4) if (data[i]! >= 64) lit++
    return lit
  })

// The balls' layer: null when it is not there, else the box and the area of what is drawn on it, in viewport px.
const balls = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas.season-fx-balls')
    if (!canvas) return null
    const { width, height } = canvas
    const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    const k = canvas.getBoundingClientRect().width / width
    const box = { area: 0, left: Infinity, right: 0, top: Infinity, bottom: 0 }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3]! < 128) continue
        box.area += k * k
        box.left = Math.min(box.left, x * k)
        box.right = Math.max(box.right, (x + 1) * k)
        box.top = Math.min(box.top, y * k)
        box.bottom = Math.max(box.bottom, (y + 1) * k)
      }
    }
    return box
  })

const scoop = async (page: Page, selector: string, to: { x: number; y: number }) => {
  const spot = await snowSpot(page, selector)
  await page.mouse.move(spot.x, spot.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y)
  await run(page, 32)
  return spot
}

// A throw: the pointer covers `dx` px in 40 ms before the release.
const fling = async (page: Page, from: { x: number; y: number }, dx: number, dy: number) => {
  await page.mouse.move(from.x, from.y)
  await run(page, 40, 20)
  await page.mouse.move(from.x + dx, from.y + dy)
  await page.mouse.up()
}

test('pressing on a pile and dragging scoops a ball out of it under the pointer', async ({ page }) => {
  await pileUp(page)
  const before = await inkOf(page, 'main h1')
  expect(await balls(page)).toBeNull()

  const spot = await snowSpot(page, 'main h1')
  await page.mouse.move(spot.x, spot.y)
  await page.mouse.down()
  await page.mouse.move(spot.x + SLOP - 2, spot.y)
  await run(page, 32)
  expect(await balls(page), 'a small move is not a drag').toBeNull()
  expect(await inkOf(page, 'main h1')).toBe(before)

  await page.mouse.move(spot.x + 40, spot.y - 60)
  await run(page, 32)
  expect(await inkOf(page, 'main h1')).toBeLessThan(before)
  const ball = (await balls(page))!
  expect(ball.area).toBeGreaterThan(50)
  expect((ball.left + ball.right) / 2).toBeCloseTo(spot.x + 40, -1)
  expect((ball.top + ball.bottom) / 2).toBeCloseTo(spot.y - 60, -1)
  expect(ball.right - ball.left).toBeLessThanOrEqual(MAX_DIAMETER)
  await page.mouse.up()
})

test('a ball thrown across the page bounces inside the viewport and melts away once it lies still', async ({ page }) => {
  await pileUp(page)
  const spot = await scoop(page, 'main h1', { x: 300, y: 300 })
  await fling(page, { x: 300, y: 300 }, 100, -30)

  let floor = 0
  let bounced = false
  const flight = []
  for (let t = 0; t < 12000; t += 100) {
    await run(page, 100, 20)
    const ball = await balls(page)
    if (!ball) break
    flight.push(ball)
    expect(ball.left).toBeGreaterThanOrEqual(-1)
    expect(ball.right).toBeLessThanOrEqual(1281)
    expect(ball.bottom).toBeLessThanOrEqual(801)
    if (ball.bottom > 780) floor = ball.bottom
    else if (floor) bounced = true
  }
  expect(spot.x).toBeGreaterThan(0)
  expect(floor, 'it reached the floor').toBeGreaterThan(780)
  expect(bounced, 'and left it again').toBe(true)
  expect(await balls(page), 'then it melted away and the layer went').toBeNull()
  expect(flight.length).toBeGreaterThan(10)
})

test('dragging a ball along the snow rolls more onto it, up to a size limit', async ({ page }) => {
  await pileUp(page)
  const spot = await snowSpot(page, 'main h1')
  await page.mouse.move(spot.x, spot.y)
  await page.mouse.down()
  await page.mouse.move(spot.x + 20, spot.y)
  await run(page, 32)
  const small = (await balls(page))!
  const width = small.right - small.left

  // Along the heading, a few px at a time, one frame between steps, so each step sweeps the snow under the ball.
  const box = (await page.locator('main h1').first().boundingBox())!
  for (let x = box.x; x < box.x + box.width; x += 6) {
    await page.mouse.move(x, spot.y)
    await run(page, 16)
  }
  const big = (await balls(page))!
  expect(big.right - big.left).toBeGreaterThan(width + 4)
  expect(big.right - big.left).toBeLessThanOrEqual(MAX_DIAMETER)
  await page.mouse.up()
})

test('two balls that meet hard burst into crumbs that fade, instead of lying about', async ({ page }) => {
  await pileUp(page)
  // The first is dropped and settles where it lands, the second is thrown flat at it from the left.
  await scoop(page, 'main h1', { x: 700, y: 250 })
  await run(page, 150, 25)
  await page.mouse.up()
  await run(page, 2500, 20)
  const lying = (await balls(page))!
  expect(lying, 'it still lies there').not.toBeNull()
  const [x, y] = [(lying.left + lying.right) / 2 - 200, (lying.top + lying.bottom) / 2 - 8]

  await scoop(page, 'main h2', { x, y })
  await fling(page, { x, y }, 100, 0)
  await run(page, 100, 20)
  expect(await balls(page), 'crumbs are flying').not.toBeNull()

  // The balls would have lain there for seconds; crumbs last 0.7 s.
  await run(page, 1000, 20)
  expect(await balls(page)).toBeNull()
})

// What a press on snow does for a page that has not opted in, or whose visitor asked for less motion: nothing new.
const selected = (page: Page) => page.evaluate(() => getSelection()!.toString().length)

test('with the option off a drag from the snow selects text and no ball appears', async ({ page }) => {
  await pileUp(page)
  await page.getByTestId('snowballs').uncheck()
  await page.evaluate(() => scrollTo(0, 0))
  await run(page, 64)
  const spot = await snowSpot(page, 'main h1')
  await page.mouse.move(spot.x, spot.y)
  await page.mouse.down()
  await page.mouse.move(spot.x + 150, spot.y + 4, { steps: 5 })
  await page.mouse.up()
  expect(await selected(page)).toBeGreaterThan(0)
  expect(await balls(page)).toBeNull()
})

test('with the option on a click on the snow still clicks and scoops nothing', async ({ page }) => {
  await pileUp(page)
  await page.evaluate(() => {
    ;(window as any).__clicks = 0
    document.querySelector('main h1')!.addEventListener('click', () => (window as any).__clicks++)
  })
  const before = await inkOf(page, 'main h1')
  const spot = await snowSpot(page, 'main h1')
  await page.mouse.click(spot.x, spot.y)
  expect(await page.evaluate(() => (window as any).__clicks)).toBe(1)
  expect(await inkOf(page, 'main h1')).toBe(before)
  expect(await balls(page)).toBeNull()
})

test('a drag that scoops from a heading inside a link does not follow the link, a plain click still does', async ({ page }) => {
  // The link fills the heading's width, so the press and the release both land on it and a click would be fired. It goes in before the snow falls: wrapping moves the text, and the piles are measured where the text is.
  await pileUp(page, () =>
    page.evaluate(() => {
      const heading = document.querySelector('main h1')!
      const link = document.createElement('a')
      link.href = '#away'
      link.style.display = 'block'
      link.append(...[...heading.childNodes].filter((node) => !(node instanceof HTMLCanvasElement)))
      heading.prepend(link)
    })
  )
  const hash = () => page.evaluate(() => location.hash)
  const spot = await snowSpot(page, 'main h1')
  await page.mouse.move(spot.x, spot.y)
  await page.mouse.down()
  await page.mouse.move(spot.x + 30, spot.y, { steps: 3 })
  await run(page, 32)
  expect(await balls(page), 'the drag scooped').not.toBeNull()
  await page.mouse.up()
  expect(await hash()).toBe('')

  await page.mouse.click(spot.x, spot.y)
  expect(await hash()).toBe('#away')
})

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('a drag over a heading selects text and no ball appears', async ({ page }) => {
    await page.goto('/')
    const box = (await page.locator('main h1').first().boundingBox())!
    await page.mouse.move(box.x + 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 120, box.y + box.height / 2, { steps: 5 })
    await page.mouse.up()
    expect(await selected(page)).toBeGreaterThan(0)
    expect(await balls(page)).toBeNull()
    await expect(page.locator('body > div[data-season-fx]')).toHaveCount(0)
  })
})
