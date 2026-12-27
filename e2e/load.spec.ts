import { boot, expect, test } from './helpers'

test('the snow chunks are requested while the page loads, not after its load event', async ({ page }) => {
  await boot(page)
  const { loadStart, snow } = await page.evaluate(() => {
    const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    const snow = performance
      .getEntriesByType('resource')
      .filter((r) => /tsparticles|\/glyphs|\/art\b/.test(r.name))
      .map((r) => ({ name: r.name, start: r.startTime }))
    return { loadStart: nav!.loadEventStart, snow }
  })
  // The engine and the season images did load (the flakes are up), and the engine was asked for before the load event.
  expect(snow.length).toBeGreaterThan(0)
  expect(Math.min(...snow.map((chunk) => chunk.start))).toBeLessThan(loadStart)
})
