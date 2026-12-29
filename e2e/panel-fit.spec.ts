import { boot, expect, layers, show, test } from './helpers'

const CODES = ['ru', 'uk', 'es', 'pt', 'de', 'fr', 'it', 'zh', 'ja', 'ko', 'kk', 'en']
const SECTIONS = ['season', 'page', 'look', 'flakes', 'code'] as const

for (const width of [1920, 1440, 390]) {
  test(`at ${width}px no control runs past the panel and the whole snippet shows, in every language`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const problems: string[] = []
    for (const code of CODES) {
      await page.addInitScript((c) => localStorage.setItem('seasonFxDemoLang', c), code)
      await page.goto('/')
      await page.locator('aside.panel').waitFor()
      const toggle = page.getByTestId('toggle')
      // The effect button reads differently on and off, and the demo remembers it.
      for (const muted of [false, true]) {
        await show(page, 'page')
        if (((await toggle.getAttribute('aria-pressed')) === 'false') !== muted) await toggle.click()
        for (const section of SECTIONS) {
          await show(page, section)
          const tabs = page.locator('.code-tabs button:not(.copy)')
          for (let tab = -1; tab < (section === 'code' ? await tabs.count() : 0); tab++) {
            if (tab >= 0) await tabs.nth(tab).click()
            const found = await page.evaluate(() => {
              const panel = document.querySelector('aside.panel')!
              const box = panel.getBoundingClientRect()
              const bad = [...panel.querySelectorAll('button, .chip, .chip-main, label, output')]
                .filter((el) => !el.matches('.copy') && !el.closest('.multiselect') && el.getClientRects().length)
                .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > box.right)
                .map((el) => `"${(el.textContent ?? '').trim().slice(0, 20)}" sticks out`)
              const pre = document.querySelector('pre')!
              if (pre.getClientRects().length) {
                if (pre.scrollHeight > pre.clientHeight + 1 || pre.scrollWidth > pre.clientWidth + 1) bad.push('the snippet scrolls')
                if (pre.getBoundingClientRect().bottom > document.querySelector('.code-tabs')!.getBoundingClientRect().top + 1) bad.push('the snippet runs under the tabs')
              }
              if (panel.scrollWidth > panel.clientWidth + 1) bad.push('the panel scrolls sideways')
              return bad
            })
            found.forEach((what) => problems.push(`${code} ${muted ? 'off' : 'on'} ${section} ${tab}: ${what}`))
          }
        }
      }
    }
    expect(problems).toEqual([])
  })
}

test('the chosen section is remembered across a reload', async ({ page }) => {
  await boot(page)
  await expect(page.getByTestId('tab-season')).toHaveAttribute('aria-selected', 'true')
  await show(page, 'look')
  await page.reload()
  await expect(page.getByTestId('tab-look')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('pile-height')).toBeVisible()
  await expect(page.getByTestId('snippet')).toBeHidden()
})

test('the panel sits above the snow layer', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await boot(page)
  const z = (selector: string) => page.locator(selector).first().evaluate((el) => +getComputedStyle(el).zIndex)
  expect(await z('aside.panel')).toBeGreaterThan(await layers(page).first().evaluate((el) => +getComputedStyle(el).zIndex))
  const onTop = await page.evaluate(() => {
    const box = document.querySelector('aside.panel')!.getBoundingClientRect()
    return !!document.elementFromPoint(box.left + box.width / 2, box.top + 60)?.closest('aside.panel')
  })
  expect(onTop).toBe(true)
})
