import { expect, test } from '@playwright/test'
import { show } from './helpers'

test.use({ viewport: { width: 1200, height: 900 } })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0)
})

const layer = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const c = (window as any).__seasonFx.container()
    const rect = c.canvas.domElement.getBoundingClientRect()
    const host = c.canvas.domElement.closest('div[aria-hidden="true"]') as HTMLElement
    return {
      top: rect.top + window.scrollY,
      height: rect.height,
      position: getComputedStyle(host).position,
      mask: getComputedStyle(host).maskImage || getComputedStyle(host).webkitMaskImage,
      count: c.particles.count as number,
      lowest: Math.max(...c.particles.filter(() => true).map((p: any) => p.position.y / c.retina.pixelRatio))
    }
  })

test('the band is a strip at the top of the page that fades out before its edge, and holds fewer flakes', async ({ page }) => {
  const full = await layer(page)
  expect(full.position).toBe('fixed')
  await show(page, 'look')
  await page.getByTestId('band').check()
  await page.waitForTimeout(1500)
  const band = await layer(page)
  expect(band.position).toBe('absolute')
  expect(band.height).toBe(240)
  expect(band.top).toBe(0)
  expect(band.mask).toContain('linear-gradient')
  expect(band.count).toBeLessThan(full.count / 2)
  // The canvas ends at the strip, so no flake can be drawn below it.
  expect(band.lowest).toBeLessThanOrEqual(240 + 20)
})

test('the band scrolls away with the page, and has no piles on the headings', async ({ page }) => {
  expect(await page.locator('canvas.season-fx-pile').count()).toBeGreaterThan(0)
  await show(page, 'look')
  await page.getByTestId('band').check()
  await page.waitForTimeout(1500)
  expect(await page.locator('canvas.season-fx-pile').count()).toBe(0)
  await page.mouse.wheel(0, 600)
  await page.waitForTimeout(300)
  expect((await layer(page)).top).toBe(0)
  expect(await page.evaluate(() => (document.querySelector('canvas')!.closest('div[aria-hidden="true"]') as HTMLElement).getBoundingClientRect().bottom)).toBeLessThan(0)
})

test('brand colours give the flakes all the token colours and a thin edge, in a band too', async ({ page }) => {
  await show(page, 'look')
  await page.getByTestId('brand').check()
  await page.getByTestId('band').check()
  await page.waitForTimeout(1500)
  const images = await page.evaluate(() => {
    const c = (window as any).__seasonFx.container()
    return [...new Set(c.particles.filter(() => true).map((p: any) => decodeURIComponent(p.image.source)))] as string[]
  })
  expect(images.length).toBeGreaterThan(6)
  for (const colour of ['#2563eb', '#7c3aed', '#ffffff']) expect(images.some((svg) => svg.includes(`fill="${colour}"`))).toBe(true)
  expect(images.every((svg) => svg.includes('stroke='))).toBe(true)
})

test('a click melts a flake inside the band', async ({ page }) => {
  await show(page, 'look')
  await page.getByTestId('band').check()
  await page.waitForTimeout(1500)
  const target = await page.evaluate(() => {
    const c = (window as any).__seasonFx.container()
    const rect = c.canvas.domElement.getBoundingClientRect()
    const p = c.particles.filter(() => true).find((q: any) => q.position.y / c.retina.pixelRatio > 60 && q.position.y / c.retina.pixelRatio < 160)
    ;(window as any).__target = { p, size: p.size.value }
    return { x: rect.left + (p.position.x + p.offset.x) / c.retina.pixelRatio, y: rect.top + (p.position.y + p.offset.y) / c.retina.pixelRatio }
  })
  await page.mouse.click(target.x, target.y)
  await page.waitForTimeout(150)
  const { size, now } = await page.evaluate(() => ({ size: (window as any).__target.size as number, now: (window as any).__target.p.size.value as number }))
  expect(now).toBeLessThan(size * 0.9)
})
