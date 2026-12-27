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
