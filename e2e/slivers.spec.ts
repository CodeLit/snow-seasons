import { bootFrozen, expect, pileSnow, test } from './helpers'

test.setTimeout(3 * 60 * 1000)
test.use({ viewport: { width: 1280, height: 900 } })

// Round and slanted letters, and an L with a foot: the walls the snow used to run down in thin strips.
test('snow does not run down the walls of big round letters in thin strips', async ({ page }) => {
  await bootFrozen(page, '/?season=christmas')
  await page.locator('main h1').evaluate((h1) => {
    h1.innerHTML = 'Langie API<br>Gaga'
    ;(h1 as HTMLElement).style.fontSize = '96px'
  })
  await page.clock.runFor(2500)
  await pileSnow(page, 'main h1', 24)

  // A strip: a canvas column at least 12 px thick whose neighbours three columns away on both sides are under half as thick.
  const strips = await page.locator('main h1 canvas.season-fx-pile').evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas
    const k = canvas.getBoundingClientRect().width / width
    const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    const thick = Array.from({ length: width }, (_, x) => {
      let n = 0
      for (let y = 0; y < height; y++) if (data[(y * width + x) * 4 + 3]! >= 128) n++
      return n * k
    })
    const gap = Math.round(6 / k)
    return thick.filter((n, x) => n >= 12 && (thick[x - gap] ?? 0) < n / 2 && (thick[x + gap] ?? 0) < n / 2).length
  })

  expect(strips).toBe(0)
})
