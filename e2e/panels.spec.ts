import { readFileSync } from 'node:fs'
import { boot, bootFrozen, expect, layers, test, show } from './helpers'

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

test('the What is new section starts with the version in package.json, collapsed, with the full file linked', async ({ page }) => {
  await boot(page)
  const news = page.getByTestId('whats-new')
  const releases = news.locator('details')
  expect(await releases.count()).toBeGreaterThan(0)
  expect(await releases.count()).toBeLessThanOrEqual(3)
  await expect(releases.first().locator('summary')).toContainText(`v${version}`)
  await expect(releases.first()).not.toHaveAttribute('open', '')
  await releases.first().locator('summary').click()
  await expect(releases.first().locator('li').first()).toBeVisible()
  const link = news.locator('a')
  await expect(link).toHaveAttribute('href', /CodeLit\/snow-seasons\/blob\/main\/CHANGELOG\.md$/)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
})

test('the code panel shows Vue, React, JS and TS for the current settings', async ({ page }) => {
  await boot(page)
  const snippet = page.getByTestId('snippet')
  await show(page, 'look')
  await page.getByTestId('cursor').uncheck()
  await expect(snippet).toContainText('<SeasonFx')
  await show(page, 'code')
  await page.getByTestId('code-react').click()
  await expect(snippet).toContainText("from 'snow-seasons/react'")
  await expect(snippet).toContainText('cursor={false}')
  await page.getByTestId('code-js').click()
  await expect(snippet).toContainText("import { createSeasonFx } from 'snow-seasons'")
  await expect(snippet).toContainText('cursor: false')
  await page.getByTestId('code-ts').click()
  await expect(snippet).toContainText("import { createSeasonFx, type SeasonFxOptions } from 'snow-seasons'")
  await expect(snippet).toContainText('cursor: false')
  await page.getByTestId('code-vue').click()
  await expect(snippet).toContainText("from 'snow-seasons/vue'")
})

test('the by-date checkboxes stop a season that the date would start, and the snippet gets the shorter form', async ({ page }) => {
  // The frozen date is Christmas Day and ?calendar leaves the choice to the date.
  await bootFrozen(page, '/?calendar')
  await expect(layers(page)).toHaveCount(1)
  const snippet = page.getByTestId('snippet')
  await expect(snippet).not.toContainText(':seasons')

  await show(page, 'season')
  await page.getByTestId('date-christmas').uncheck()
  await expect(snippet).toContainText(`:seasons="{ except: ['christmas'] }"`)
  await expect
    .poll(async () => {
      await page.clock.runFor(1000)
      return layers(page).count()
    })
    .toBe(0)

  await page.getByTestId('date-christmas').check()
  await expect
    .poll(async () => {
      await page.clock.runFor(1000)
      return layers(page).count()
    })
    .toBe(1)

  // Leaving two ticked reads shorter as a list.
  for (const id of ['halloween', 'valentine', 'easter']) await page.getByTestId(`date-${id}`).uncheck()
  await expect(snippet).toContainText(`:seasons="['christmas', 'carnaval']"`)
})

test('every external link on the page opens in a new tab without handing over the opener', async ({ page }) => {
  await boot(page)
  await page.waitForFunction(() => document.querySelector('codelit-credit')?.shadowRoot?.querySelector('a'))
  const links = await page.evaluate(() =>
    [...document.querySelectorAll('a'), ...[...document.querySelectorAll('codelit-credit')].flatMap((el) => [...el.shadowRoot!.querySelectorAll('a')])]
      .filter((a) => new URL(a.href, location.href).origin !== location.origin)
      .map((a) => ({ href: a.href, target: a.target, rel: a.rel }))
  )
  // The GitHub and npm buttons, the changelog link and the two credits.
  expect(links.length).toBeGreaterThanOrEqual(5)
  for (const link of links) expect(link, link.href).toMatchObject({ target: '_blank', rel: expect.stringContaining('noopener') })
})
