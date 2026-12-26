import { expect, test } from '@playwright/test'

const SEASONS = ['Halloween', 'Valentine', 'Easter', 'Carnaval']

// tsParticles caches each emoji in an OffscreenCanvas bitmap; this records, for every bitmap, how many opaque pixels sit on its border.
const RECORD_BITMAPS = `(() => {
  window.__bitmaps = []
  const original = OffscreenCanvas.prototype.transferToImageBitmap
  OffscreenCanvas.prototype.transferToImageBitmap = function () {
    const bitmap = original.call(this)
    const copy = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = copy.getContext('2d')
    context.drawImage(bitmap, 0, 0)
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height)
    let border = 0
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const onEdge = x === 0 || y === 0 || x === width - 1 || y === height - 1
      if (onEdge && data[(y * width + x) * 4 + 3] > 8) border++
    }
    window.__bitmaps.push({ width, border })
    return bitmap
  }
})()`

for (const deviceScaleFactor of [1, 2]) {
  for (const [name, viewport] of [['wide', { width: 1280, height: 800 }], ['phone', { width: 390, height: 800 }]] as const) {
    test.describe(`${name} at DPR ${deviceScaleFactor}`, () => {
      test.use({ viewport, deviceScaleFactor })

      for (const season of SEASONS) {
        test(`${season} emoji are not cropped by their cache bitmap`, async ({ page }) => {
          await page.addInitScript(RECORD_BITMAPS)
          await page.goto('/')
          await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0)
          await page.evaluate(() => ((window as any).__bitmaps.length = 0))
          await page.getByRole('button', { name: season, exact: true }).click()
          await page.waitForFunction(() => (window as any).__bitmaps.length >= 3)
          const bitmaps: { width: number; border: number }[] = await page.evaluate(() => (window as any).__bitmaps)
          for (const bitmap of bitmaps) expect(bitmap.border, `a ${bitmap.width}px emoji bitmap has opaque pixels on its border`).toBe(0)
        })
      }
    })
  }
}
