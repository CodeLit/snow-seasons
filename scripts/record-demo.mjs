// Re-records docs/demo.gif from the running demo: snow piling, hover melt, a selection melting a pile, Halloween and back.
//   npm run demo        (in another terminal, http://localhost:5173)
//   DEMO_URL=http://localhost:5173/ node scripts/record-demo.mjs
// Needs ffmpeg on the PATH. The snow gets a head start before the clip begins, so the piles are already there.
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const URL = process.env.DEMO_URL ?? 'http://localhost:5173/'
const OUT = join(import.meta.dirname, '..', 'docs', 'demo.gif')
const WARM_MS = 40_000
const CLIP_S = 9
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const dir = mkdtempSync(join(tmpdir(), 'snow-seasons-gif-'))
const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 1000, height: 640 },
  colorScheme: 'dark',
  locale: 'en-US',
  recordVideo: { dir, size: { width: 1000, height: 640 } }
})
const page = await context.newPage()
await page.goto(URL)
await page.locator('[data-testid=intensity]').evaluate((input) => {
  input.value = '0.8'
  input.dispatchEvent(new Event('input', { bubbles: true }))
})
await page.getByTestId('melt-hover').check()
await sleep(WARM_MS)

// The clip is worthless without piles under it: count the lit pixels of the heading canvases.
const lit = await page.evaluate(() => [...document.querySelectorAll('main h1 canvas.season-fx-pile, main h2 canvas.season-fx-pile')].reduce((sum, canvas) => {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
  return sum + data.filter((_, i) => i % 4 === 3 && data[i] >= 64).length
}, 0))
console.log(`pile pixels at the start of the clip: ${lit}`)
if (lit < 2000) throw new Error('the piles are too thin to record')

const clipStart = Date.now()
const head = await page.locator('main h1').first().boundingBox()
const y = head.y + head.height / 2

// Hover melt: the pointer sweeps along the heading.
await page.mouse.move(head.x, y)
await page.mouse.move(head.x + head.width, y, { steps: 40 })
await sleep(800)

// A selection melts the pile under it.
const second = await page.locator('main h2').first().boundingBox()
await page.mouse.click(second.x + 20, second.y + second.height / 2, { clickCount: 3 })
await sleep(1500)
await page.mouse.click(5, 5)

await page.getByRole('button', { name: /halloween/i }).click()
await sleep(3000)
await page.getByRole('button', { name: /christmas/i }).click()
await sleep(Math.max(0, CLIP_S * 1000 - (Date.now() - clipStart)))

await context.close()
await browser.close()

const video = join(dir, readdirSync(dir).find((name) => name.endsWith('.webm')))
mkdirSync(join(import.meta.dirname, '..', 'docs'), { recursive: true })
// The clip is the last CLIP_S seconds; the palette keeps the gradients of the snow without dithering noise.
const filters = 'fps=10,scale=720:-1:flags=lanczos'
execFileSync('ffmpeg', ['-y', '-sseof', `-${CLIP_S}`, '-i', video, '-vf', `${filters},split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, OUT], { stdio: 'inherit' })
rmSync(dir, { recursive: true })
