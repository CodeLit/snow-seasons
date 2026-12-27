import type { Page } from '@playwright/test'
import { boot, expect, test } from './helpers'

// Safari on a phone gives no focus to a button that is tapped, and a tap on bare page moves none: the panel cannot rely on focus events.
const toggle = (page: Page) => page.locator('season-controls button').first()
const mute = (page: Page) => page.locator('season-controls .mute')

test('a tap outside the panel closes it', async ({ page }) => {
  await boot(page)
  await toggle(page).tap()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await page.locator('main').first().tap({ position: { x: 4, y: 4 } })
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
})

test('with the slider focused by script, a tap on mute mutes and keeps the panel open', async ({ page }) => {
  await boot(page)
  await toggle(page).tap()
  await page.locator('season-controls input').evaluate((el) => (el as HTMLInputElement).focus())
  await expect(mute(page)).toHaveAttribute('aria-pressed', 'true')
  await mute(page).tap()
  await expect(mute(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
})
