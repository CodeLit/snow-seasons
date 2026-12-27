import { boot, expect, layers, test } from './helpers'

test.use({ viewport: { width: 1280, height: 800 } })

const button = (page: import('@playwright/test').Page) => page.locator('season-controls button').first()

test('the demo shows the controls, in step with the demo\'s own switch', async ({ page }) => {
  await boot(page)
  await expect(button(page)).toBeVisible()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')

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

// A real phone widens the layout viewport to fit an overflowing panel, which hides the overflow from a width comparison: a resized desktop window cannot show it.
test.describe('on a touch phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })

  const PLACES = [['left edge', 0, 80], ['centre', 173, 80], ['right edge', 346, 80], ['bottom left corner', 0, 756], ['bottom right corner', 346, 756]] as const
  for (const [place, left, top] of PLACES) {
    test(`the panel opened at the ${place} stays inside the screen`, async ({ page }) => {
      await boot(page)
      await page.evaluate(([x, y]) => {
        const controls = document.querySelector('season-controls') as HTMLElement
        controls.style.cssText = `position:fixed;top:${y}px;left:${x}px`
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
