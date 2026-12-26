// @vitest-environment happy-dom
import type { Container, ISourceOptions } from '@tsparticles/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSeasonFx, type SeasonFx, type SeasonFxOptions } from '../src/controller'

const FADE_MS = 800
const FLAKES = 5
const CHRISTMAS = new Date(2026, 11, 24)
const JUNE = new Date(2026, 5, 15)

type Fake = Container & { options: ISourceOptions; destroyed: boolean; paused: boolean }

// A tsParticles stand-in: every load makes a container with a few flakes, destroy() takes it off the live set.
const makeEngine = (delay = 0) => {
  const live = new Set<Fake>()
  const all: Fake[] = []
  const loadEngine = vi.fn(async () => ({
    async load({ options }: { options: ISourceOptions }) {
      for (let i = 0; i < delay; i++) await Promise.resolve()
      const particles = Array.from({ length: FLAKES }, (_, i) => ({ position: { x: i * 10, y: i * 20 }, interactivity: { events: { onHover: { enable: true } } } }))
      const container = {
        options,
        destroyed: false,
        paused: false,
        actualOptions: { interactivity: (options.interactivity as object) ?? undefined },
        particles: { filter: (fn: () => boolean) => particles.filter(fn) },
        pause() {
          container.paused = true
        },
        play() {
          container.paused = false
        },
        destroy() {
          container.destroyed = true
          live.delete(container)
        }
      } as unknown as Fake
      live.add(container)
      all.push(container)
      return container
    }
  }))
  return { live, all, loadEngine }
}

// Controllable matchMedia: `set` flips a query and notifies its listeners.
const installMedia = () => {
  const state = new Map<string, { matches: boolean; listeners: Set<() => void> }>()
  const entry = (query: string) => state.get(query) ?? state.set(query, { matches: false, listeners: new Set() }).get(query)!
  vi.stubGlobal('matchMedia', (query: string) => {
    const e = entry(query)
    return {
      get matches() {
        return e.matches
      },
      addEventListener: (_: string, fn: () => void) => e.listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => e.listeners.delete(fn)
    }
  })
  window.matchMedia = globalThis.matchMedia
  return (query: string, matches: boolean) => {
    const e = entry(query)
    e.matches = matches
    e.listeners.forEach((fn) => fn())
  }
}

const hosts = () => document.body.querySelectorAll('div[aria-hidden="true"]').length
const flush = () => vi.advanceTimersByTimeAsync(0)
const fade = () => vi.advanceTimersByTimeAsync(FADE_MS)
const flakesIn = (live: Set<Fake>) => [...live].reduce((sum, c) => sum + c.particles.filter(() => true).length, 0)

let fx: SeasonFx | undefined
const start = (engine: ReturnType<typeof makeEngine>, extra: SeasonFxOptions = {}) =>
  (fx = createSeasonFx({ date: CHRISTMAS, urlOverride: false, piles: false, loadEngine: engine.loadEngine, ...extra }))

let setMedia: ReturnType<typeof installMedia>
beforeEach(() => {
  vi.useFakeTimers()
  setMedia = installMedia()
  localStorage.clear()
  document.documentElement.removeAttribute('style')
  document.body.innerHTML = ''
})
afterEach(() => {
  fx?.destroy()
  fx = undefined
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('window', () => {
  it('draws only inside a season window, and loads nothing outside one', async () => {
    const engine = makeEngine()
    start(engine, { date: JUNE })
    await flush()
    expect(engine.loadEngine).not.toHaveBeenCalled()
    expect(hosts()).toBe(0)
    fx!.setOptions({ season: 'easter' })
    await flush()
    expect(engine.live.size).toBe(1)
    expect(fx!.season).toBe('easter')
  })

  it('layers sit at z-index -1 and ignore the pointer', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const host = document.body.querySelector<HTMLElement>('div[aria-hidden="true"]')!
    expect(host.style.zIndex).toBe('-1')
    expect(host.style.pointerEvents).toBe('none')
    expect(host.style.position).toBe('fixed')
  })

  it('reads ?season= from the URL unless told not to', async () => {
    window.history.replaceState({}, '', '/?season=valentine')
    const engine = makeEngine()
    start(engine, { date: JUNE, urlOverride: true })
    await flush()
    expect(fx!.season).toBe('valentine')
    window.history.replaceState({}, '', '/')
  })
})

describe('on/off switch', () => {
  it('fades out over 0.8 s, then destroys the container and the layer', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const host = document.body.querySelector<HTMLElement>('div[aria-hidden="true"]')!
    fx!.setEnabled(false)
    expect(host.style.opacity).toBe('0')
    expect(host.style.transition).toContain(`${FADE_MS}ms`)
    await vi.advanceTimersByTimeAsync(FADE_MS - 1)
    expect(engine.live.size).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.live.size).toBe(0)
    expect(hosts()).toBe(0)
  })

  it('still fades out a layer that was made by a restart, without a fade-in', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    fx!.setOptions({ density: 2 })
    await flush()
    const host = document.body.querySelector<HTMLElement>('div[aria-hidden="true"]')!
    expect(host.style.opacity).toBe('1')
    fx!.setEnabled(false)
    expect(host.style.opacity).toBe('0')
    expect(host.style.transition).toContain(`${FADE_MS}ms`)
  })

  it('persists the off switch under the key, and a stored off keeps it off on the next visit', async () => {
    const engine = makeEngine()
    start(engine, { storageKey: 'mySwitch' })
    await flush()
    fx!.setEnabled(false)
    expect(localStorage.getItem('mySwitch')).toBe('off')
    fx!.destroy()
    const again = makeEngine()
    start(again, { storageKey: 'mySwitch' })
    await flush()
    expect(again.live.size).toBe(0)
    fx!.setEnabled(true)
    expect(localStorage.getItem('mySwitch')).toBeNull()
    await flush()
    expect(again.live.size).toBe(1)
  })

  it('off then on gives flakes again, fading in from 0', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    fx!.setEnabled(false)
    await fade()
    fx!.setEnabled(true)
    await flush()
    expect(engine.live.size).toBe(1)
    expect(flakesIn(engine.live)).toBe(FLAKES)
    expect(hosts()).toBe(1)
  })

  it('off, on, off, on in quick succession ends on, with one layer and flakes', async () => {
    const engine = makeEngine(3)
    start(engine)
    await flush()
    for (const on of [false, true, false, true]) fx!.setEnabled(on)
    await flush()
    await fade()
    expect(fx!.enabled).toBe(true)
    expect(engine.live.size).toBe(1)
    expect(flakesIn(engine.live)).toBe(FLAKES)
    expect(hosts()).toBe(1)
  })

  it('off, on, off in quick succession ends off with nothing left', async () => {
    const engine = makeEngine(3)
    start(engine)
    await flush()
    for (const on of [false, true, false]) fx!.setEnabled(on)
    await flush()
    await fade()
    expect(engine.live.size).toBe(0)
    expect(hosts()).toBe(0)
  })

  it('a switch flipped while the engine is still loading discards the stale load', async () => {
    const engine = makeEngine(20)
    start(engine)
    // The engine is in, tsParticles.load is in flight: this is the load a later switch has to throw away.
    for (let i = 0; i < 5; i++) await Promise.resolve()
    fx!.setEnabled(false)
    fx!.setEnabled(true)
    await flush()
    await fade()
    expect(engine.all.length).toBe(2)
    expect(engine.live.size).toBe(1)
    expect(hosts()).toBe(1)
  })

  it('reports the change', () => {
    const onChange = vi.fn()
    start(makeEngine(), { onChange })
    fx!.setEnabled(false)
    fx!.setEnabled(false)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(false)
  })
})

describe('reduced motion and a hidden tab', () => {
  it('draws nothing under prefers-reduced-motion, and follows the query live and instantly', async () => {
    setMedia('(prefers-reduced-motion: reduce)', true)
    const engine = makeEngine()
    start(engine)
    await flush()
    expect(engine.live.size).toBe(0)
    setMedia('(prefers-reduced-motion: reduce)', false)
    await flush()
    expect(engine.live.size).toBe(1)
    setMedia('(prefers-reduced-motion: reduce)', true)
    expect(engine.live.size).toBe(0)
    expect(hosts()).toBe(0)
  })

  it('has no fade under reduced motion', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    setMedia('(prefers-reduced-motion: reduce)', true)
    expect(engine.live.size).toBe(0)
  })

  it('pauses in a hidden tab and plays again when it is shown', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const [container] = [...engine.live]
    let hidden = true
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(container!.paused).toBe(true)
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    expect(container!.paused).toBe(false)
    delete (document as { hidden?: boolean }).hidden
  })
})

describe('theme tokens', () => {
  const snowOf = (c: Fake) => decodeURIComponent((c.options.particles!.shape as unknown as { options: { image: { src: string } } }).options.image.src)

  it('colours the flakes from the tokens passed in', async () => {
    const engine = makeEngine()
    start(engine, { tokens: { snow: '#112233' } })
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('stroke="#112233"')
  })

  it('reads missing tokens from the CSS custom properties, light and dark', async () => {
    document.documentElement.style.setProperty('--season-snow', '#445566')
    const engine = makeEngine()
    start(engine)
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('#445566')
    document.documentElement.style.setProperty('--season-snow', '#fafafa')
    fx!.refreshTokens()
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('#fafafa')
  })

  it('recolours in place: one container, the flakes where they were', async () => {
    const engine = makeEngine()
    start(engine, { tokens: { snow: '#111111' } })
    await flush()
    const before = [...engine.live][0]!.particles.filter(() => true).map((p) => ({ ...p.position }))
    fx!.setOptions({ tokens: { snow: '#eeeeee' } })
    await flush()
    expect(engine.live.size).toBe(1)
    const after = [...engine.live][0]!.particles.filter(() => true).map((p) => ({ ...p.position }))
    expect(after).toEqual(before)
    expect(snowOf([...engine.live][0]!)).toContain('#eeeeee')
  })
})

describe('look options', () => {
  it('density, size and speed scale the look and restart it', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const base = [...engine.live][0]!.options.particles!
    fx!.setOptions({ density: 2, size: 2, speed: 2 })
    await flush()
    expect(engine.live.size).toBe(1)
    const scaled = [...engine.live][0]!.options.particles!
    expect((scaled.number as { value: number }).value).toBe((base.number as { value: number }).value * 2)
    expect((scaled.size as { value: { max: number } }).value.max).toBe((base.size as { value: { max: number } }).value.max * 2)
    expect((scaled.move as { speed: number }).speed).toBe((base.move as { speed: number }).speed * 2)
  })

  it('cursor false builds the effect without the interactivity', async () => {
    const engine = makeEngine()
    start(engine, { cursor: false })
    await flush()
    expect([...engine.live][0]!.options.interactivity).toBeUndefined()
    fx!.setOptions({ cursor: true })
    await flush()
    expect([...engine.live][0]!.options.interactivity).toBeDefined()
  })

  it('every season builds', async () => {
    for (const season of ['christmas', 'halloween', 'valentine', 'easter', 'carnaval'] as const) {
      const engine = makeEngine()
      start(engine, { season })
      await flush()
      expect(engine.live.size).toBe(1)
      fx!.destroy()
    }
  })
})

describe('destroy', () => {
  it('removes every layer, including one that is still fading', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    fx!.setEnabled(false)
    fx!.destroy()
    expect(engine.live.size).toBe(0)
    expect(hosts()).toBe(0)
    await fade()
    expect(engine.all.every((c) => c.destroyed)).toBe(true)
  })
})
