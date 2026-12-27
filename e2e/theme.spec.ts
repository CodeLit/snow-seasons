import type { Page } from '@playwright/test'
import { bootFrozen, expect, pileSnow, test, show } from './helpers'

// What a viewer must be able to see is the ratio against the page behind it. Snow is pure white, so the demo's light page is a light blue (#a9c8e8) that gives it 1.7:1.
const MIN_CONTRAST = { light: 1.25, dark: 2 }

/**
 * WCAG contrast ratio of the flake pixels, each composited over the page's background colour. They are read from the effect canvas, not
 * from a screenshot diff: on a CI runner the text switches antialiasing when the layer is hidden, and 27k changed text pixels drowned the flakes.
 */
const contrast = (page: Page) =>
  page.evaluate(() => {
    const lum = (r: number, g: number, bl: number) => [r, g, bl].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0)
    const [br, bgc, bb] = getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.map(Number) as [number, number, number]
    const back = lum(br, bgc, bb)
    const source = document.querySelector<HTMLCanvasElement>('body > div[data-season-fx] canvas')!
    const copy = document.createElement('canvas')
    copy.width = source.width
    copy.height = source.height
    const ctx = copy.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(source, 0, 0)
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data
    const ratios: number[] = []
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]! / 255
      if (a === 0) continue
      const mix = (c: number, b: number) => c * a + b * (1 - a)
      const front = lum(mix(data[i]!, br), mix(data[i + 1]!, bgc), mix(data[i + 2]!, bb))
      ratios.push((Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05))
    }
    ratios.sort((x, y) => x - y)
    // The strongest tenth: a flake's thin arms blend into the page at their edges, its body and rim must not.
    return { pixels: ratios.length, p90: ratios[Math.floor(ratios.length * 0.9)] ?? 0 }
  })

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

    test('with the library defaults, flakes and piles stand out from the page', async ({ page }) => {
      await bootFrozen(page)
      // The demo's own tokens equal the defaults; reset them so the library's choice is what is measured.
      await page.evaluate(() => ['--season-snow', '--season-snow-rim', '--season-snow-edge'].forEach((name) => document.documentElement.style.setProperty(name, 'initial')))
      await pileSnow(page)
      const flakes = await contrast(page)
      expect(flakes.pixels).toBeGreaterThan(200)
      expect(flakes.p90).toBeGreaterThanOrEqual(MIN_CONTRAST[scheme])
      expect(await pileContrast(page)).toBeGreaterThanOrEqual(MIN_CONTRAST[scheme])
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
  await show(page, 'look')
  await page.getByTestId('brand').check()
  await expect.poll(settled).toContain('#2563eb')
  await page.getByTestId('brand').uncheck()
  await expect.poll(settled).toBe(before)
})

// The fill of a pile follows what is behind its own heading, not the page: a dark band on a light page gets the near-white pile, the others the white one.
test.describe('light page', () => {
  test.use({ colorScheme: 'light' })
  test.setTimeout(3 * 60 * 1000)

  test('a heading on a dark band gets the near-white pile, the others the white one', async ({ page }) => {
    await page.addInitScript(() =>
      addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style')
        style.textContent = 'main h1 { background: #0b3d2e }'
        document.head.append(style)
      })
    )
    await bootFrozen(page)
    await pileSnow(page)
    // The colour of the opaque pixels of a heading's pile, as one rgb.
    const fill = (heading: string) =>
      page.evaluate((selector) => {
        const canvas = document.querySelector<HTMLCanvasElement>(`${selector} canvas.season-fx-pile`)!
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
        for (let i = 0; i < data.length; i += 4) if (data[i + 3]! >= 250) return [data[i]!, data[i + 1]!, data[i + 2]!]
        return null
      }, heading)
    expect(await fill('main h1')).toEqual([244, 247, 251])
    expect(await fill('main h2')).toEqual([255, 255, 255])
  })
})

test('a saturated button in the middle of a white page does not turn its snow white', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await bootFrozen(page)
  const flakeFill = async () => {
    await page.clock.runFor(100)
    return page.evaluate(() => /fill="([^"]+)"/.exec(decodeURIComponent((window as any).__seasonFx.container()?.options.particles.shape.options.image[0].src))?.[1])
  }
  await show(page, 'page')
  await page.getByTestId('bg-custom').fill('#ffffff')
  await expect.poll(flakeFill).toBe('#b0def8')
  await page.evaluate(() => {
    const button = document.createElement('button')
    button.style.cssText = 'position:fixed;left:calc(50% - 90px);top:calc(50% - 25px);width:180px;height:50px;z-index:9999;background:rgb(29, 78, 216)'
    document.body.append(button)
    ;(window as any).__seasonFx.refreshTokens()
  })
  // Long enough for a wrongly dark page to have swapped the textures.
  for (let i = 0; i < 10; i++) await flakeFill()
  expect(await flakeFill()).toBe('#b0def8')
})

test('the lightest blue swatch gets deep ice flakes and piles, a mid-tone blue gets white', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await bootFrozen(page)
  const flakeFill = async () => {
    await page.clock.runFor(100)
    return page.evaluate(() => /fill="([^"]+)"/.exec(decodeURIComponent((window as any).__seasonFx.container()?.options.particles.shape.options.image[0].src))?.[1])
  }
  await show(page, 'page')
  await page.getByRole('button', { name: 'Blue #d4e6f9' }).click()
  await expect.poll(flakeFill).toBe('#8fc3ea')
  await pileSnow(page, 'main h1', 14)
  const pile = await page.locator('main h1 canvas.season-fx-pile').evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]! >= 250) return [data[i]!, data[i + 1]!, data[i + 2]!]
    return null
  })
  expect(pile).toEqual([143, 195, 234])
  await page.getByRole('button', { name: 'Blue #a9c8e8' }).click()
  await expect.poll(flakeFill).toBe('#ffffff')
})
