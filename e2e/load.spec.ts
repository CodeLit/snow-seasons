import { boot, expect, test } from './helpers'

test('no snow chunk is fetched while the page loads, only after it', async ({ page }) => {
  await boot(page)
  const { loadStart, snow } = await page.evaluate(() => {
    const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    const snow = performance
      .getEntriesByType('resource')
      .filter((r) => /tsparticles|\/glyphs|\/art\b/.test(r.name))
      .map((r) => ({ name: r.name, start: r.startTime }))
    return { loadStart: nav!.loadEventStart, snow }
  })
  // The engine and the season images did load (the flakes are up), and every request began after the load event.
  expect(snow.length).toBeGreaterThan(0)
  for (const chunk of snow) expect(chunk.start, chunk.name).toBeGreaterThanOrEqual(loadStart)
})
