import type { Page } from '@playwright/test'
import { bootFrozen, expect, layers, test } from './helpers'

// Both themes see the same snow rules: what a viewer must be able to see is the ratio against the page behind it.
const MIN_CONTRAST = 2

/** WCAG contrast ratio of the flake pixels (the page with the effect layer against the same page without it) and of the opaque pile pixels. */
const contrast = async (page: Page) => {
  // The layer fades in over real time, which the fake clock does not move: a fast runner would measure it half faded (1.4 on CI against 2.4 here).
  await expect(layers(page)).toHaveCSS('opacity', '1')
  const withFx = (await page.screenshot()).toString('base64')
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('body > div[data-season-fx]').forEach((d) => (d.style.visibility = 'hidden')))
  const without = (await page.screenshot()).toString('base64')
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('body > div[data-season-fx]').forEach((d) => (d.style.visibility = '')))
  return page.evaluate(
    async ([a, b]) => {
      const read = async (data: string) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(bitmap, 0, 0)
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data
      }
      const lum = (r: number, g: number, bl: number) => [r, g, bl].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0)
      const ratio = (x: number, y: number) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
      const [on, off] = [await read(a), await read(b)]
      const ratios: number[] = []
      for (let i = 0; i < on.length; i += 4) {
        if (Math.abs(on[i]! - off[i]!) + Math.abs(on[i + 1]! - off[i + 1]!) + Math.abs(on[i + 2]! - off[i + 2]!) < 40) continue
        ratios.push(ratio(lum(on[i]!, on[i + 1]!, on[i + 2]!), lum(off[i]!, off[i + 1]!, off[i + 2]!)))
      }
      ratios.sort((x, y) => x - y)
      // The strongest tenth: a flake's thin arms blend into the page at their edges, its body and rim must not.
      return { pixels: ratios.length, p90: ratios[Math.floor(ratios.length * 0.9)] ?? 0 }
    },
    [withFx, without]
  )
}

/** The fill of the pile pixels that are fully opaque, against the page behind the heading. */
const pileContrast = (page: Page) =>
  page.evaluate(() => {
    const lum = (r: number, g: number, bl: number) => [r, g, bl].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0)
    const bg = /\d+/g
    const [br, bgc, bb] = getComputedStyle(document.body).backgroundColor.match(bg)!.map(Number) as [number, number, number]
    const canvas = document.querySelector<HTMLCanvasElement>('main h1 canvas.season-fx-pile')!
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let best = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]! < 250) continue
      const [x, y] = [lum(data[i]!, data[i + 1]!, data[i + 2]!), lum(br, bgc, bb)]
      best = Math.max(best, (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05))
    }
    return best
  })

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme })

    // 40 simulated seconds plus two screenshots take over a minute on a slow Linux runner.
    test.setTimeout(3 * 60 * 1000)

    test('with the library defaults, flakes and piles stand out from the page by 2:1', async ({ page }) => {
      await bootFrozen(page)
      // The demo's own tokens equal the defaults; reset them so the library's choice is what is measured.
      await page.evaluate(() => ['--season-snow', '--season-snow-rim', '--season-snow-edge'].forEach((name) => document.documentElement.style.setProperty(name, 'initial')))
      for (let s = 0; s < 40; s++) await page.clock.runFor(1000)
      const flakes = await contrast(page)
      expect(flakes.pixels).toBeGreaterThan(200)
      expect(flakes.p90).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(await pileContrast(page)).toBeGreaterThanOrEqual(MIN_CONTRAST)
    })
  })
}

test('the brand colours switch off again: flakes go back to the page colours', async ({ page }) => {
  await bootFrozen(page)
  // The distinct fills of the flake textures; empty while the field is rebuilt for a new colour.
  const fills = () =>
    page.evaluate(() => {
      const images: { src: string }[] = (window as any).__seasonFx.container()?.options.particles.shape.options.image ?? []
      return [...new Set(images.map((image) => /fill="([^"]+)"/.exec(decodeURIComponent(image.src))![1]))].join(' ')
    })
  const settled = async () => {
    await page.clock.runFor(100)
    return fills()
  }
  const before = await fills()
  expect(before).not.toBe('')
  await page.getByTestId('brand').check()
  await expect.poll(settled).toContain('#2563eb')
  await page.getByTestId('brand').uncheck()
  await expect.poll(settled).toBe(before)
})
