import { expect, test } from './helpers'

const LOADS = 10

// The garland needs no particle engine: it hangs on every load at Christmas, also when the engine never arrives.
for (const engine of ['loaded', 'blocked']) {
  test(`the garland is there on every one of ${LOADS} loads at Christmas, engine ${engine}`, async ({ page }) => {
    if (engine === 'blocked') await page.route(/tsparticles/, (route) => route.abort())

    for (let load = 0; load < LOADS; load++) {
      await page.goto('/?season=christmas')

      await expect(page.locator('[data-season-garland]'), `load ${load + 1}`).toHaveCount(1)
      await expect(page.locator('[class*=garland]'), `load ${load + 1}`).toHaveCount(1)
    }
  })
}
