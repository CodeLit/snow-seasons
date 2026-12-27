import { expect, test, type Page } from '@playwright/test'
import { show } from './helpers'

test.use({ viewport: { width: 1000, height: 700 } })

// Client coordinates of the flake nearest the middle of the viewport, as the pointer would see it.
const aim = (page: Page) =>
  page.evaluate(() => {
    const container = (window as any).__seasonFx.container()
    const ratio = container.retina.pixelRatio
    const flakes = container.particles.filter(() => true)
    let best: any
    let bestGap = Infinity
    for (const p of flakes) {
      const x = (p.position.x + p.offset.x) / ratio
      const y = (p.position.y + p.offset.y) / ratio
      const gap = Math.hypot(x - 500, y - 350)
      if (gap < bestGap) [best, bestGap] = [{ x, y, radius: p.getRadius() / ratio }, gap]
    }
    return best as { x: number; y: number; radius: number }
  })

const count = (page: Page) => page.evaluate(() => (window as any).__seasonFx.container().particles.count as number)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    ;(window as any).__clicks = 0
    document.addEventListener('click', () => (window as any).__clicks++)
  })
  await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0, undefined, { polling: 50 })
})

test('a click on a flake melts it, the page still gets the click, and the field refills', async ({ page }) => {
  const before = await count(page)
  const { x, y } = await aim(page)
  await page.mouse.click(x, y)
  await expect.poll(() => page.evaluate(() => (window as any).__clicks)).toBe(1)
  await page.waitForTimeout(700)
  // The melted flake is gone and a new one has taken its place at the top.
  await expect.poll(() => count(page), { timeout: 5000 }).toBe(before)
})

test('a click on a flake takes it out of the field while it melts', async ({ page }) => {
  // The flake is picked and clicked inside one evaluate: a flake keeps moving between two calls, and a slow runner makes that gap wide.
  const sizes = await page.evaluate(async () => {
    const container = (window as any).__seasonFx.container()
    const ratio = container.retina.pixelRatio
    let target: any
    let bestGap = Infinity
    for (const p of container.particles.filter(() => true)) {
      const gap = Math.hypot((p.position.x + p.offset.x) / ratio - 500, (p.position.y + p.offset.y) / ratio - 350)
      if (gap < bestGap) [target, bestGap] = [p, gap]
    }
    const x = (target.position.x + target.offset.x) / ratio
    const y = (target.position.y + target.offset.y) / ratio
    const start = target.size.value
    await new Promise<void>((resolve) => {
      document.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerId: 1, isPrimary: true }))
      document.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, pointerId: 1, isPrimary: true }))
      setTimeout(resolve, 150)
    })
    return { start, mid: target.size.value, gone: target.destroyed }
  })
  expect(sizes.mid).toBeLessThan(sizes.start)
  expect(sizes.gone).toBe(false)
})

test('a drag across a flake leaves it alone', async ({ page }) => {
  const before = await count(page)
  const { x, y } = await aim(page)
  await page.mouse.move(x - 40, y)
  await page.mouse.down()
  await page.mouse.move(x + 40, y, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(700)
  expect(await count(page)).toBe(before)
})

test('with melt off a click leaves the flake alone', async ({ page }) => {
  await show(page, 'look')
  await page.getByTestId('melt').uncheck()
  const { x, y } = await aim(page)
  const before = await page.evaluate(() => (window as any).__seasonFx.container().particles.filter(() => true).map((p: any) => p.size.value))
  await page.mouse.click(x, y)
  await page.waitForTimeout(600)
  const after = await page.evaluate(() => (window as any).__seasonFx.container().particles.filter(() => true).map((p: any) => p.size.value))
  expect(after.length).toBe(before.length)
  expect(Math.min(...after)).toBeGreaterThan(0.5)
})

// The flake nearest the middle of the viewport, kept so its melt can be read later.
const mark = (page: Page) =>
  page.evaluate(() => {
    const container = (window as any).__seasonFx.container()
    const ratio = container.retina.pixelRatio
    let best: any
    let bestGap = Infinity
    for (const p of container.particles.filter(() => true)) {
      const x = (p.position.x + p.offset.x) / ratio
      const y = (p.position.y + p.offset.y) / ratio
      const gap = Math.hypot(x - 500, y - 350)
      if (gap < bestGap) [best, bestGap] = [{ x, y, p }, gap]
    }
    ;(window as any).__marked = { p: best.p, start: best.p.size.value }
    return { x: best.x as number, y: best.y as number }
  })

const meltedMark = (page: Page) =>
  page.evaluate(() => {
    const { p, start } = (window as any).__marked
    return p.destroyed || p.size.value < start * 0.9
  })

test('with hover melting on, a pointer passing over a flake melts it without a click', async ({ page }) => {
  await show(page, 'look')
  await page.getByTestId('melt-hover').check()
  // Ticking the box can scroll the panel, and a scroll holds the reaction off for a moment: aim again until it is on.
  // The flake is picked and the pointer sent inside one evaluate: a flake keeps moving between two calls, and a slow runner makes that gap wide.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const container = (window as any).__seasonFx.container()
          const ratio = container.retina.pixelRatio
          let target: any
          let bestGap = Infinity
          for (const p of container.particles.filter(() => true)) {
            const gap = Math.hypot((p.position.x + p.offset.x) / ratio - 500, (p.position.y + p.offset.y) / ratio - 350)
            if (gap < bestGap) [target, bestGap] = [p, gap]
          }
          const start = target.size.value
          const clientX = (target.position.x + target.offset.x) / ratio
          const clientY = (target.position.y + target.offset.y) / ratio
          document.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, pointerId: 1, pointerType: 'mouse', isPrimary: true }))
          await new Promise((resolve) => setTimeout(resolve, 150))
          return target.destroyed || target.size.value < start * 0.9
        }),
      { timeout: 5000 }
    )
    .toBe(true)
})

test('with the default click mode, a pointer passing over a flake leaves it alone', async ({ page }) => {
  const { x, y } = await mark(page)
  await page.mouse.move(x - 30, y)
  await page.mouse.move(x, y, { steps: 6 })
  await page.waitForTimeout(700)
  expect(await meltedMark(page)).toBe(false)
})
