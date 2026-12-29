import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 1728, height: 1000 }, colorScheme: 'dark' })

const SEASONS = [
  { id: 'christmas', label: 'Christmas', images: 8, roll: false },
  { id: 'halloween', label: 'Halloween', images: 8, roll: true },
  { id: 'valentine', label: "Valentine's", images: 3, roll: false },
  { id: 'easter', label: 'Easter', images: 10, roll: true },
  { id: 'carnaval', label: 'Carnival', images: 12, roll: true }
]

const sources = () => (window as any).__seasonFx.container()?.particles.filter(() => true).map((p: any) => p.image?.source) ?? []

const pick = async (page: Page, label: string) => {
  const same = await page.getByRole('button', { name: label, exact: true }).getAttribute('aria-pressed')
  const before = same === 'true' ? [] : await page.evaluate(sources)
  await page.getByRole('button', { name: label, exact: true }).click()
  await page.waitForFunction(
    ([name, old]) => {
      const now = (window as any).__seasonFx.container()?.particles.filter(() => true) ?? []
      return document.querySelector('[aria-pressed="true"]')?.textContent?.includes(name) && now.length > 0 && now.every((p: any) => !old.includes(p.image?.source))
    },
    [label, before] as const
  )
  await page.waitForTimeout(1500)
}

const inspect = (page: Page) =>
  page.evaluate(() => {
    const c = (window as any).__seasonFx.container()
    // Halloween's bats and pumpkins are drawn shapes, covered in looks.spec.ts.
    const all = c.particles.filter((p: any) => p.shape === 'image')
    return {
      shape: c.actualOptions.particles.shape.type,
      options: JSON.stringify(c.actualOptions.particles.shape),
      images: new Set(all.map((p: any) => p.image?.source)).size,
      loaded: all.filter((p: any) => p.image?.loaded).length,
      count: all.length,
      rolling: all.filter((p: any) => p.roll?.enable).length,
      width: all.map((p: any) => (p.getRadius() * 2) / c.retina.pixelRatio)
    }
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => (window as any).__seasonFx?.container?.()?.particles?.count > 0)
})

for (const season of SEASONS) {
  test(`${season.label} is drawn from loaded images, with no emoji`, async ({ page }) => {
    await pick(page, season.label)
    const seen = await inspect(page)
    expect(seen.shape).toBe('image')
    expect(seen.options).not.toContain('emoji')
    expect(seen.count).toBeGreaterThan(0)
    expect(seen.loaded).toBe(seen.count)
    expect(seen.images).toBeGreaterThan(1)
    expect(seen.images).toBeLessThanOrEqual(season.images)
    expect(seen.rolling > 0).toBe(season.roll)
  })
}

test('icon seasons keep roughly the size of the old emoji, confetti stays small', async ({ page }) => {
  for (const [label, min, max] of [['Halloween', 18, 34], ["Valentine's", 18, 34], ['Easter', 18, 34], ['Carnival', 6, 18]] as const) {
    await pick(page, label)
    const { width } = await inspect(page)
    expect(Math.min(...width)).toBeGreaterThanOrEqual(min)
    expect(Math.max(...width)).toBeLessThanOrEqual(max)
  }
})

test('confetti is sparser than the snow', async ({ page }) => {
  const snow = (await inspect(page)).count
  await pick(page, 'Carnival')
  expect((await inspect(page)).count).toBeLessThan(snow / 2)
})

test('a season downloads only its own images', async ({ page }) => {
  const chunks: string[] = []
  page.on('request', (request) => /\/(glyphs|art)\./.test(request.url()) && chunks.push(request.url().match(/\/(glyphs|art)\./)![1]!))
  await pick(page, 'Halloween')
  await pick(page, "Valentine's")
  expect(chunks).toContain('art')
  expect(chunks).not.toContain('glyphs')
})
