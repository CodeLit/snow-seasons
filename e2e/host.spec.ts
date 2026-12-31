import { bootFrozen, expect, test } from './helpers'

test.use({ viewport: { width: 1280, height: 800 } })

// A dev tool or browser extension that moves every fixed element aside clears `left` when it has nothing to make room for.
test('the snow layer keeps the full width when a script clears left on fixed elements', async ({ page }) => {
  await page.addInitScript(() => {
    const clear = () => document.querySelectorAll('*').forEach((el) => getComputedStyle(el).position === 'fixed' && ((el as HTMLElement).style.left = ''))
    new MutationObserver(clear).observe(document, { childList: true, subtree: true })
  })
  await bootFrozen(page, '/?season=christmas')

  const layer = await page.evaluate(() => {
    const host = document.querySelector<HTMLElement>('div[data-season-fx]')!
    const canvas = host.querySelector<HTMLCanvasElement>('canvas:not(.season-fx-pile)')!
    return { width: host.getBoundingClientRect().width, canvas: canvas.width / devicePixelRatio }
  })

  expect(layer.width).toBe(1280)
  expect(layer.canvas).toBe(1280)
})
