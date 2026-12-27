// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const seen = vi.hoisted(() => ({ enabled: undefined as undefined | (() => boolean) }))
vi.mock('../src/balls', () => ({
  startBalls: (_ground: unknown, _edge: unknown, enabled: () => boolean) => {
    seen.enabled = enabled
    return () => {}
  }
}))
vi.mock('../src/caps', async (original) => ({ ...(await original<typeof import('../src/caps')>()), startCaps: () => ({ stop: () => {}, setEdge: () => {}, meltAt: () => {} }) }))

const { createSeasonFx } = await import('../src/controller')
await import('../src/glyphs')
await import('../src/art')

// One engine whose containers do nothing: enough for a season to mount and own a `caps`.
const loadEngine = async () => ({ load: async () => ({ destroy() {}, pause() {}, play() {}, canvas: { size: { width: 1000, height: 800 } }, particles: { count: 0, filter: () => [], removeQuantity() {}, addParticle() {} }, actualOptions: { particles: { move: { speed: 1 }, groups: { near: { move: { speed: 2.5 } } } } } }) }) as never

let reduced = false
let fx: ReturnType<typeof createSeasonFx> | undefined
const start = (extra = {}) => (fx = createSeasonFx({ date: new Date(2026, 11, 24), urlOverride: false, loadEngine, ...extra }))
const flush = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  reduced = false
  const matchMedia = () => ({ get matches() { return reduced }, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  window.matchMedia = matchMedia as never
  localStorage.clear()
  document.body.innerHTML = ''
})
afterEach(() => {
  fx?.destroy()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('keeps snowballs off until an option turns them on, and off again under reduced motion', async () => {
  start()
  await flush()
  expect(seen.enabled!()).toBe(false)
  fx!.setOptions({ snowballs: true })
  expect(seen.enabled!()).toBe(true)
  reduced = true
  expect(seen.enabled!()).toBe(false)
  reduced = false
  fx!.setOptions({ snowballs: false })
  expect(seen.enabled!()).toBe(false)
})

it('takes the option at creation', async () => {
  start({ snowballs: true })
  await flush()
  expect(seen.enabled!()).toBe(true)
})
