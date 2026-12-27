import { bootFrozen, expect, layers, test } from './helpers'

// A site's own wrapper with an opaque background must not hide the snow: the layer sits above it, and the pointer still goes through.
test('flakes are drawn over an element with an opaque background', async ({ page }) => {
  await bootFrozen(page)
  await page.evaluate(() => {
    const cover = document.createElement('div')
    cover.id = 'cover'
    cover.style.cssText = 'position:fixed;inset:0;z-index:10;background:#000'
    document.body.append(cover)
  })
  const withSnow = await page.screenshot()
  await layers(page).evaluate((el) => (el.style.visibility = 'hidden'))
  const without = await page.screenshot()
  expect(withSnow.equals(without)).toBe(false)

  await layers(page).evaluate((el) => (el.style.visibility = ''))
  expect(await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.id)).toBe('cover')
})
