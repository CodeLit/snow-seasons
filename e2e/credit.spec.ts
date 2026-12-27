import { expect, test } from './helpers'

test.use({ viewport: { width: 1280, height: 800 } })

const credit = (variant: string) => `codelit-credit[variant="${variant}"]`

// The text, the link and the look the element paints, read from inside its shadow root.
const read = (page: import('@playwright/test').Page, selector: string) =>
  page.locator(selector).evaluate((host) => {
    const link = host.shadowRoot!.querySelector('a')!
    return {
      text: host.shadowRoot!.textContent!.replace(/\s+/g, ' ').trim().replace(/^.*?(by Codelit).*$/, '$1'),
      href: link.href,
      rel: link.rel,
      target: link.target,
      family: getComputedStyle(host).fontFamily,
      weight: getComputedStyle(host).fontWeight,
      size: getComputedStyle(host).fontSize,
      linkColor: getComputedStyle(link).color,
      textColor: getComputedStyle(host).color
    }
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
})

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme })

    test('the byline and the footer render the credit, linked and set in Caveat', async ({ page }) => {
      for (const [variant, size] of [['byline', '28px'], ['foot', '24px']] as const) {
        const seen = await read(page, credit(variant))
        expect(seen.text).toBe('by Codelit')
        expect(seen.href).toBe('https://github.com/CodeLit')
        expect(seen.rel).toBe('noopener noreferrer')
        expect(seen.target).toBe('_blank')
        expect(seen.family).toContain('Codelit Caveat')
        expect(seen.weight).toBe('600')
        expect(seen.size).toBe(size)
      }
      await expect.poll(() => page.evaluate(() => document.fonts.check("600 28px 'Codelit Caveat'"))).toBe(true)
      expect(await page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Codelit Caveat') && f.status === 'loaded'))).toBe(true)
    })

    test('the link takes the page accent and "by" the muted text colour', async ({ page }) => {
      const { linkColor, textColor } = await read(page, credit('byline'))
      const token = await page.evaluate(() => {
        const probe = document.createElement('i')
        const colour = (name: string) => {
          probe.style.color = `var(${name})`
          document.body.append(probe)
          const value = getComputedStyle(probe).color
          probe.remove()
          return value
        }
        return { accent: colour('--accent'), muted: colour('--muted') }
      })
      expect(linkColor).toBe(token.accent)
      expect(textColor).toBe(token.muted)
    })
  })
}

test('the byline shares the title baseline', async ({ page }) => {
  // The element is defined after the demo's own script and its font chunk have loaded: before that it is an empty box with no baseline of its own.
  await page.waitForFunction(() => document.querySelector('.title codelit-credit')?.shadowRoot?.querySelector('span'))
  // The title's width depends on the machine's fonts, and a byline that does not fit wraps by design: size the title so it fits anywhere.
  await page.locator('main h1').evaluate((h1) => (h1.style.fontSize = '2.6rem'))
  const baselines = await page.evaluate(() => {
    const base = (el: Element) => {
      const probe = document.createElement('span')
      probe.style.cssText = 'display:inline-block;width:0;height:0'
      ;(el.shadowRoot ?? el).append(probe)
      const y = probe.getBoundingClientRect().bottom
      probe.remove()
      return y
    }
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON()
    return [base(document.querySelector('main h1')!), base(document.querySelector('.title codelit-credit')!), { h1: box('main h1'), credit: box('.title codelit-credit'), title: box('.title') }] as const
  })
  // The boxes are in the message so a failure on another machine says whether the byline wrapped.
  expect(Math.abs(baselines[0] - baselines[1]), JSON.stringify(baselines[2])).toBeLessThan(2)
})
