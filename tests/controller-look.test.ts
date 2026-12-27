// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const looks = vi.hoisted(() => [] as Array<[string, { colour: string; light: boolean } | undefined]>)

vi.mock('../src/balls', () => ({ startBalls: () => () => {} }))
vi.mock('../src/caps', async (original) => ({
  ...(await original<typeof import('../src/caps')>()),
  startCaps: () => ({ stop: () => {}, setLook: (edge: string, snow?: { colour: string; light: boolean }) => looks.push([edge, snow]), meltAt: () => {} })
}))

const { createSeasonFx } = await import('../src/controller')
await import('../src/glyphs')
await import('../src/art')

const loadEngine = async () => ({ load: async () => ({ destroy() {}, pause() {}, play() {}, canvas: { size: { width: 1000, height: 800 } }, particles: { count: 0, filter: () => [], removeQuantity() {}, addParticle() {} }, actualOptions: { particles: { move: { speed: 1 }, groups: { near: { move: { speed: 2.5 } } } } } }) }) as never

let fx: ReturnType<typeof createSeasonFx> | undefined
const start = (extra = {}) => (fx = createSeasonFx({ date: new Date(2026, 11, 24), urlOverride: false, loadEngine, ...extra }))
const flush = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  window.matchMedia = matchMedia as never
  localStorage.clear()
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('style')
  looks.length = 0
})
afterEach(() => {
  fx?.destroy()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const last = () => looks.at(-1)!

it('gives the piles the flake colour (pale ice under the blue ones) and a deeper edge, for the automatic colours', async () => {
  document.body.style.background = 'rgb(255, 255, 255)'
  start()
  await flush()
  expect(last()).toEqual(['#a9d2ef', { colour: '#cfe6f9', light: true }])
  document.body.style.background = 'rgb(169, 200, 232)'
  fx!.refreshTokens()
  await flush()
  expect(last()).toEqual(['color-mix(in srgb, #ffffff 80%, #5b8fc7)', { colour: '#ffffff', light: true }])
  document.body.style.background = 'rgb(15, 23, 42)'
  fx!.refreshTokens()
  await flush()
  expect(last()).toEqual(['color-mix(in srgb, #f8fafc 80%, #5b8fc7)', { colour: '#f8fafc', light: false }])
})

it('keeps a snow colour the page chose as it is, the default blue included', async () => {
  document.body.style.background = 'rgb(255, 255, 255)'
  document.documentElement.style.setProperty('--season-snow', '#b0def8')
  start()
  await flush()
  expect(last()).toEqual(['color-mix(in srgb, #b0def8 80%, #5b8fc7)', { colour: '#b0def8', light: true }])
})

it('follows a snow colour the page chose, and lets the page choose the edge too', async () => {
  document.body.style.background = 'rgb(255, 255, 255)'
  document.documentElement.style.setProperty('--season-snow', '#ff0000, #00ff00')
  start()
  await flush()
  expect(last()).toEqual(['color-mix(in srgb, #ff0000 80%, #5b8fc7)', { colour: '#ff0000', light: true }])
  document.documentElement.style.setProperty('--season-snow-edge', 'rgba(1, 2, 3, 0.5)')
  fx!.refreshTokens()
  await flush()
  expect(last()).toEqual(['rgba(1, 2, 3, 0.5)', { colour: '#ff0000', light: true }])
})
