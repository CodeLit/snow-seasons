import { test as base, expect, type Page } from '@playwright/test'

// Runs before every page script. A seeded Math.random makes the flake field repeatable; the counters feed the loop, draw and
// frame-cost assertions. The pile canvases are counted apart from the snow canvas so a redraw of one never hides the other.
const INSTRUMENT = `(() => {
  let a = 0x9e3779b9
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const w = window
  w.__raf = 0
  w.__rafMs = 0
  w.__pileClears = 0
  w.__snowClears = 0
  const raf = w.requestAnimationFrame.bind(w)
  w.requestAnimationFrame = (cb) => {
    w.__raf++
    return raf((time) => {
      const start = performance.now()
      cb(time)
      w.__rafMs += performance.now() - start
    })
  }
  const clear = CanvasRenderingContext2D.prototype.clearRect
  CanvasRenderingContext2D.prototype.clearRect = function (...args) {
    if (this.canvas.classList.contains('season-fx-pile')) w.__pileClears++
    else w.__snowClears++
    return clear.apply(this, args)
  }
  w.__longTasks = []
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((e) => w.__longTasks.push(e.duration))).observe({ entryTypes: ['longtask'] })
  } catch {}
})()`

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(INSTRUMENT)
    await use(page)
  }
})
export { expect }

/** The demo is up and the engine has made its first flakes. */
export const boot = async (page: Page, url = '/') => {
  await page.goto(url)
  await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0)
}

/** Steps a simulated clock until the engine has made its first flakes. */
export const untilFlakes = async (page: Page) => {
  while (!(await page.evaluate(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0))) await page.clock.runFor(100)
}

/**
 * Boots on a fixed date with the clock paused: only `clock.runFor` moves time, so the seeded snowfall is the same on every machine.
 * A running fake clock still follows real time between steps, which made each run differ.
 */
export const bootFrozen = async (page: Page, url = '/') => {
  // Paused before the navigation: a slow load can no longer carry the running clock past the pause point ("Cannot fast-forward to the past").
  await page.clock.install({ time: new Date('2026-12-25T10:00:00') })
  await page.clock.pauseAt(new Date('2026-12-25T10:00:10'))
  await page.goto(url)
  await untilFlakes(page)
}

/** The effect layers on the page: one while it runs, none while it is off; a fading one still counts until it is removed. */
export const layers = (page: Page) => page.locator('body > div[data-season-fx]')

/** Live flakes (a destroyed one stays in the engine's list for a frame). */
export const flakes = (page: Page) =>
  page.evaluate(() => (window as any).__seasonFx.container()?.particles.filter((p: any) => !p.destroyed).length ?? 0)

export const setLevel = (page: Page, value: number) =>
  page.getByTestId('intensity').evaluate((input: HTMLInputElement, level) => {
    input.value = String(level)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, value)

/** requestAnimationFrame loops running on the page besides this probe: calls scheduled per frame, over one second. */
export const loops = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const w = window as any
        const start = w.__raf
        const t0 = performance.now()
        let frames = 0
        const tick = () => {
          frames++
          if (performance.now() - t0 < 1000) requestAnimationFrame(tick)
          else resolve((w.__raf - start - frames) / frames)
        }
        requestAnimationFrame(tick)
      })
  )

export const hoverEnabled = (page: Page) => page.evaluate(() => (window as any).__seasonFx.container().actualOptions.interactivity.events.onHover.enable as boolean)
