// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// The real engine refuses `loadSlim` once a container has run, which silently left every restart with no flakes.
const engine = vi.hoisted(() => ({ initialized: false, loads: 0, live: 0, updaters: [] as string[], shapes: [] as string[] }))

vi.mock('@tsparticles/engine', () => ({
  tsParticles: {
    pluginManager: {
      register: async (load: (e: unknown) => void) =>
        load({ pluginManager: { addParticleUpdater: (name: string) => engine.updaters.push(name), addShape: (names: string[]) => engine.shapes.push(...names) } })
    },
    async load() {
      engine.initialized = true
      engine.loads++
      engine.live++
      return {
        actualOptions: { particles: { groups: { near: {} } } },
        canvas: { size: { width: 100 } },
        particles: { count: 1, filter: (fn: () => boolean) => [{ position: { x: 0, y: 0 }, velocity: { x: 0, y: 1 }, retina: { moveSpeed: 1 } }].filter(fn), addParticle() {}, removeQuantity() {} },
        pause() {},
        play() {},
        destroy: () => engine.live--
      }
    }
  }
}))
vi.mock('@tsparticles/slim', () => ({
  loadSlim: vi.fn(async () => {
    if (engine.initialized) throw new Error('Registration APIs must be called before engine initialization')
  })
}))

vi.mock('@tsparticles/updater-roll', () => ({ loadRollUpdater: vi.fn(async () => {}) }))

const { loadSlim } = await import('@tsparticles/slim')
const { createSeasonFx } = await import('../src/controller')
await import('../src/glyphs')
await import('../src/spooky')

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})
afterEach(() => vi.useRealTimers())

it('registers the slim loaders once, so toggles, option changes and a second controller all still get flakes', async () => {
  const fx = createSeasonFx({ date: new Date(2026, 11, 24), urlOverride: false, piles: false })
  await vi.advanceTimersByTimeAsync(200) // the engine loads after the page's idle moment
  expect(engine.live).toBe(1)

  fx.setMuted(true)
  await vi.advanceTimersByTimeAsync(800)
  fx.setMuted(false)
  await vi.advanceTimersByTimeAsync(0)
  fx.setOptions({ density: 2 })
  await vi.advanceTimersByTimeAsync(0)
  expect(engine.live).toBe(1)

  const second = createSeasonFx({ date: new Date(2026, 11, 24), urlOverride: false, piles: false })
  await vi.advanceTimersByTimeAsync(0)
  expect(engine.live).toBe(2)

  expect(engine.loads).toBeGreaterThanOrEqual(4)
  expect(loadSlim).toHaveBeenCalledTimes(1)
  expect(engine.updaters).toEqual(['flip'])
  expect(engine.shapes).toEqual(['bat', 'pumpkin'])
  fx.destroy()
  second.destroy()
})
