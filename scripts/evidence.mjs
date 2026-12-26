// Headless evidence for the demo page: screenshots, a ~10 s video and the numbers behind the guarantees.
//   DEMO_URL=http://127.0.0.1:5188/ OUT=/path/to/dir PLAYWRIGHT_FROM=/path/to/package.json node scripts/evidence.mjs
// Playwright is not a dependency of this repo: PLAYWRIGHT_FROM names a package.json next to an install of playwright-core.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const URL = process.env.DEMO_URL ?? 'http://127.0.0.1:5188/'
const OUT = process.env.OUT ?? 'evidence'
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? join(process.cwd(), 'package.json'))('playwright-core')
mkdirSync(OUT, { recursive: true })

const WIDE = { width: 1512, height: 900 }
const PHONE = { width: 390, height: 844 }
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const report = {}

// Everything the page tells us goes through the exposed component instance.
const probe = (page) =>
  page.evaluate(() => {
    const container = window.__seasonFx.container()
    const flakes = container ? container.particles.filter(() => true) : []
    return {
      flakes: flakes.length,
      hoverOn: flakes.filter((p) => p.interactivity?.events.onHover.enable).length,
      layers: [...document.body.children].filter((el) => el.getAttribute('aria-hidden') === 'true' && el.style.position === 'fixed').length
    }
  })

const nearCursor = (page, x, y, r, seconds) =>
  page.evaluate(
    async ([x, y, r, seconds]) => {
      const container = window.__seasonFx.container()
      const samples = []
      for (let i = 0; i < seconds * 20; i++) {
        samples.push(container.particles.filter((p) => Math.hypot(p.position.x - x, p.position.y - y) < r).length)
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      return samples.reduce((a, b) => a + b, 0) / samples.length
    },
    [x, y, r, seconds]
  )

const pilePixels = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('canvas.season-fx-pile')].reduce((sum, canvas) => {
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) sum++
      return sum
    }, 0)
  )

// Pixels the effect has actually painted: the page with the effect on against the same page with it off. A shape that failed to load
// leaves nothing to differ while the particles still exist. (tsParticles draws on an offscreen canvas, so its pixels cannot be read directly.)
const paintedPixels = async (page) => {
  const toggle = page.getByTestId('toggle')
  const on = (await page.screenshot()).toString('base64')
  await toggle.click()
  await sleep(1300)
  const off = (await page.screenshot()).toString('base64')
  await toggle.click()
  await sleep(1500)
  return page.evaluate(async ([a, b]) => {
    const read = async (data) => {
      const img = new Image()
      img.src = `data:image/png;base64,${data}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return ctx.getImageData(0, 0, img.width, img.height).data
    }
    const [x, y] = await Promise.all([read(a), read(b)])
    let differing = 0
    for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 24) differing++
    return differing
  }, [on, off])
}

const fps = (page, seconds) =>
  page.evaluate(
    (seconds) =>
      new Promise((resolve) => {
        let frames = 0
        const end = performance.now() + seconds * 1000
        const tick = () => (performance.now() < end ? (frames++, requestAnimationFrame(tick)) : resolve(frames / seconds))
        requestAnimationFrame(tick)
      }),
    seconds
  )

const open = async (browser, viewport, extra = {}) => {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, ...extra })
  const page = await context.newPage()
  await page.goto(URL)
  await page.waitForFunction(() => window.__seasonFx?.container())
  return { context, page }
}

const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] })

// Screenshots and numbers at desktop width.
{
  const { context, page } = await open(browser, WIDE)
  await sleep(10_000)
  report.piles = { pixelsAt10s: await pilePixels(page) }
  await page.screenshot({ path: join(OUT, 'light-1512.png') })
  await page.getByRole('button', { name: 'Dark' }).click()
  await sleep(1500)
  report.recolour = await probe(page)
  await page.screenshot({ path: join(OUT, 'dark-1512.png') })
  await page.getByRole('button', { name: 'Light' }).click()
  await sleep(1000)
  report.flakesAtRest = await probe(page)
  report.fps = await fps(page, 3)
  report.paintedPixels = {}
  for (const season of ['Christmas', 'Halloween', 'Valentine', 'Easter', 'Carnaval']) {
    await page.getByRole('button', { name: season }).click()
    await sleep(2500)
    report.paintedPixels[season] = await paintedPixels(page)
  }
  await page.getByRole('button', { name: 'Christmas' }).click()
  await sleep(9000)

  // Cursor reaction: flakes within 110 px of a parked cursor, button free vs button held.
  const spot = { x: 600, y: 300 }
  const away = async () => {
    await page.mouse.move(40, 40)
    await sleep(2500)
  }
  await away()
  await page.mouse.move(spot.x, spot.y, { steps: 10 })
  await page.mouse.down()
  await sleep(800)
  const held = await probe(page)
  const heldMean = await nearCursor(page, spot.x, spot.y, 110, 8)
  await page.mouse.up()
  await away()
  await page.mouse.move(spot.x, spot.y, { steps: 10 })
  await sleep(800)
  const free = await probe(page)
  const freeMean = await nearCursor(page, spot.x, spot.y, 110, 8)
  report.cursor = { radius: 110, meanFlakesNearHeld: +heldMean.toFixed(2), meanFlakesNearFree: +freeMean.toFixed(2), hoverFlagsHeld: `${held.hoverOn}/${held.flakes}`, hoverFlagsFree: `${free.hoverOn}/${free.flakes}` }

  // A drag across the page with the button down must not touch the piles. The first count is taken once the button is down.
  await away()
  await page.mouse.move(100, 200)
  await page.mouse.down()
  const before = await pilePixels(page)
  for (let i = 0; i < 30; i++) {
    await page.mouse.move(100 + i * 40, 200 + (i % 5) * 30)
    await sleep(60)
  }
  const during = await pilePixels(page)
  await page.mouse.up()
  report.pilesDuringDrag = { before, during, unchanged: before === during }

  // Scrolling: same, counted after the first wheel event and before the 250 ms settle runs out.
  await page.mouse.move(40, 40)
  await page.mouse.wheel(0, 120)
  const preScroll = await pilePixels(page)
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, 120)
    await sleep(30)
  }
  const midScroll = await pilePixels(page)
  report.pilesDuringScroll = { before: preScroll, during: midScroll, unchanged: preScroll === midScroll, scrolled: await page.evaluate(() => scrollY) }
  await page.evaluate(() => scrollTo(0, 0))

  // Off, then on, with the opacity sampled every 100 ms inside the page, so the click latency does not blur the curve.
  const toggle = page.getByTestId('toggle')
  const fadeOut = await page.evaluate(async () => {
    const layer = [...document.body.children].find((el) => el.style.position === 'fixed')
    document.querySelector('[data-testid=toggle]').click()
    const samples = []
    for (let i = 0; i <= 10; i++) {
      samples.push(+Number(getComputedStyle(layer).opacity).toFixed(2))
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    return samples
  })
  await sleep(300)
  const off = await probe(page)
  await toggle.click()
  await sleep(2000)
  const on = await probe(page)
  await toggle.click()
  await toggle.click()
  await toggle.click()
  await toggle.click()
  await sleep(2000)
  const quick = await probe(page)
  // The volume knob: the count follows the slider on the same container, and 0 mutes.
  const level = async (value) => {
    await page.evaluate((v) => {
      const input = document.querySelector('[data-testid=intensity]')
      input.value = v
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }, value)
    await sleep(value === 0 ? 1500 : 300)
    return page.evaluate(() => {
      const c = window.__seasonFx.container()
      return { flakes: c?.particles.count ?? 0, near: c ? c.particles.filter((p) => p.group === 'near').length : 0, sameContainer: c === window.__first, layers: document.querySelectorAll('canvas.tsparticles, [id^=tsparticles]').length }
    })
  }
  await page.evaluate(() => (window.__first = window.__seasonFx.container()))
  report.intensity = {}
  for (const value of [0.2, 1, 0.7, 0.3, 0.9, 0.5, 0]) report.intensity[value] = await level(value)
  report.intensity.mutedAfterZero = await page.evaluate(() => document.querySelector('[data-testid=toggle]').textContent)
  await toggle.click()
  await sleep(2000)
  report.intensity.unmuted = await probe(page)
  report.intensity.unmutedButton = await page.evaluate(() => document.querySelector('[data-testid=toggle]').textContent)
  report.offOn = { opacityEvery100msDuringFadeOut: fadeOut, afterOff: off, afterOn: on, afterFourQuickClicks: quick }
  await context.close()
}

// The same page at phone width: no sideways scroll, comfortable tap targets.
{
  const { context, page } = await open(browser, PHONE)
  await sleep(2500)
  report.phone = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth - innerWidth,
    smallestTarget: Math.round(Math.min(...[...document.querySelectorAll('button, label')].map((el) => Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height)))),
    flakes: window.__seasonFx.container().particles.filter(() => true).length
  }))
  await page.screenshot({ path: join(OUT, 'light-390.png') })
  await context.close()
}

// The ~10 s recording: sweep, held-button drag, scroll, off then on.
{
  const dir = join(OUT, 'video')
  const { context, page } = await open(browser, WIDE, { recordVideo: { dir, size: WIDE } })
  const sweep = async (y, from, to) => {
    for (let i = 0; i <= 40; i++) {
      await page.mouse.move(from + ((to - from) * i) / 40, y + Math.sin(i / 4) * 60)
      await sleep(35)
    }
  }
  await sleep(3500)
  await sweep(300, 100, 1000)
  await page.mouse.move(150, 250)
  await page.mouse.down()
  await sweep(450, 150, 1000)
  await page.mouse.up()
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, 90)
    await sleep(120)
  }
  await sleep(400)
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await page.getByTestId('toggle').click()
  await sleep(1700)
  await page.getByTestId('toggle').click()
  await sleep(2200)
  await page.getByRole('button', { name: 'Dark' }).click()
  await sleep(1500)
  const video = page.video()
  await context.close()
  report.video = await video.path()
}

await browser.close()
writeFileSync(join(OUT, 'numbers.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
