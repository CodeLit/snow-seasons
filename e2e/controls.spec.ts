import { boot, expect, layers, test, show } from './helpers'

test.use({ viewport: { width: 1280, height: 800 } })

const button = (page: import('@playwright/test').Page) => page.locator('season-controls button').first()

test('the demo shows the controls, in step with the demo\'s own switch', async ({ page }) => {
  await boot(page)
  await expect(button(page)).toBeVisible()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')

  await show(page, 'page')
  await page.getByTestId('toggle').click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')

  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('toggle')).toHaveText('Effect on')
  await expect(layers(page)).toHaveCount(1)
})

// Each click lands and renders once. The loop itself is pinned in tests/controls.test.ts: headless Chromium does not fire the pointerenter that feeds it.
test('with a mouse every click on the button lands, and the control does not render in a loop', async ({ page }) => {
  await boot(page)
  await page.evaluate(() => {
    const toggle = document.querySelector('season-controls')!.shadowRoot!.querySelector('button')!
    ;(window as any).__renders = 0
    new MutationObserver((records) => ((window as any).__renders += records.length)).observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'] })
  })
  await button(page).hover()
  for (const pressed of ['false', 'true', 'false']) {
    await button(page).click()
    await expect(button(page)).toHaveAttribute('aria-pressed', pressed)
  }
  expect(await page.evaluate(() => (window as any).__renders)).toBeLessThan(10)
})

test('on a phone the button and the slider are 44 px targets that stay on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await boot(page)
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!
  await button(page).hover()
  const toggle = await box('season-controls button')
  const slider = await box('season-controls input')
  expect(toggle.width).toBeGreaterThanOrEqual(44)
  expect(toggle.height).toBeGreaterThanOrEqual(44)
  expect(slider.height).toBeGreaterThanOrEqual(44)
  expect(slider.x).toBeGreaterThanOrEqual(0)
  expect(slider.x + slider.width).toBeLessThanOrEqual(390)
})

// The panel is in the top layer: nothing on the page can paint over it, and it keeps off a bar pinned to the viewport.
const panelVisible = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const host = document.querySelector('season-controls')!
    const box = host.shadowRoot!.querySelector('.panel')!.getBoundingClientRect()
    const points = [[box.left + 8, box.top + 8], [box.right - 8, box.top + 8], [box.left + 8, box.bottom - 8], [box.right - 8, box.bottom - 8], [box.left + box.width / 2, box.top + box.height / 2]]
    return { inside: box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth, topmost: points.every(([x, y]) => document.elementFromPoint(x!, y!) === host), box: { top: box.top, bottom: box.bottom } }
  })

test('a fixed bottom bar does not cover the panel: it opens upward and is fully visible', async ({ page }) => {
  await boot(page)
  await page.evaluate(() => {
    const bar = document.createElement('div')
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:56px;z-index:9999;background:#111'
    document.body.append(bar)
    const controls = document.querySelector('season-controls') as HTMLElement
    controls.style.cssText = 'position:fixed;left:40px;bottom:56px'
    document.body.append(controls)
  })
  const controlTop = (await page.locator('season-controls').boundingBox())!.y
  await button(page).hover()
  await expect(page.locator('season-controls .panel')).toHaveClass(/up/)
  const shown = await panelVisible(page)
  expect(shown.inside).toBe(true)
  expect(shown.topmost).toBe(true)
  expect(shown.box.bottom).toBeLessThanOrEqual(controlTop + 1)
})

test('a section with its own stacking context does not paint over the panel', async ({ page }) => {
  await boot(page)
  await page.evaluate(() => {
    const cover = document.createElement('section')
    cover.style.cssText = 'position:absolute;left:0;top:140px;width:100%;height:300px;z-index:50;transform:translateZ(0);background:#c00'
    document.body.append(cover)
    const controls = document.querySelector('season-controls') as HTMLElement
    controls.style.cssText = 'position:absolute;left:40px;top:100px;z-index:1'
    document.body.append(controls)
  })
  await button(page).hover()
  await expect(page.locator('season-controls .panel')).toHaveClass(/open/)
  expect((await panelVisible(page)).topmost).toBe(true)
})

// A real phone widens the layout viewport to fit an overflowing panel, which hides the overflow from a width comparison: a resized desktop window cannot show it.
test.describe('on a touch phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })

  const PLACES = [['left edge', 0, 80], ['centre', 173, 80], ['right edge', 346, 80], ['bottom left corner', 0, 756], ['bottom right corner', 346, 756]] as const
  for (const [place, left, top] of PLACES) {
    test(`the panel opened at the ${place} stays inside the screen`, async ({ page }) => {
      await boot(page)
      await page.evaluate(([x, y]) => {
        const controls = document.querySelector('season-controls') as HTMLElement
        controls.style.cssText = `position:fixed;top:${y}px;left:${x}px;z-index:60`
        document.body.append(controls)
      }, [left, top])
      await button(page).tap()
      const panel = page.locator('season-controls .panel')
      await expect(panel).toHaveClass(/open/)
      await page.locator('season-controls input').fill('0.8')
      const box = (await panel.boundingBox())!
      const { client, scroll } = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }))
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(client)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height).toBeLessThanOrEqual(800)
      expect(scroll).toBe(client)
    })
  }
})
