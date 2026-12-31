// @vitest-environment happy-dom
import type { Container, ISourceOptions } from '@tsparticles/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FLAKES } from '../src/glyphs'
import { createSeasonFx, type SeasonFx, type SeasonFxOptions } from '../src/controller'

// The season images are lazy chunks: loaded once up front so the fake-timer flushes below do not wait on module loading.
await import('../src/glyphs')
await import('../src/art')

const FADE_MS = 800
// The reference look (intensity 0.5) at the happy-dom window width: 70 far and 30 near flakes.
const REFERENCE = 100
const CHRISTMAS = new Date(2026, 11, 24)
const JUNE = new Date(2026, 5, 15)

type Fake = Container & { options: ISourceOptions; destroyed: boolean; paused: boolean; forced: number }

// A tsParticles stand-in: every load makes a container whose particle manager keeps groups like the real one, destroy() takes it off the live set.
const makeEngine = (delay = 0) => {
  const live = new Set<Fake>()
  const all: Fake[] = []
  const loadEngine = vi.fn(async () => ({
    async load({ options }: { options: ISourceOptions }) {
      for (let i = 0; i < delay; i++) await Promise.resolve()
      const total = (options.particles!.number as { value: number }).value
      const groups = Object.entries((options.particles!.groups ?? {}) as Record<string, { number: { value: number } }>)
      type Flake = { group?: string; position: { x: number; y: number }; velocity: { x: number; y: number }; retina: { moveSpeed: number }; interactivity: { events: { onHover: { enable: boolean } } } }
      const list: Flake[] = []
      const add = (group?: string, at?: { x: number; y: number }) => {
        const flake: Flake = { group, position: at ? { ...at } : { x: list.length * 10, y: list.length * 20 }, velocity: { x: 0, y: 1 }, retina: { moveSpeed: group === 'near' ? 2 : 1 }, interactivity: { events: { onHover: { enable: true } } } }
        list.push(flake)
        return flake
      }
      for (const [name, group] of groups) for (let i = 0; i < group.number.value; i++) add(name)
      for (let i = list.length; i < total; i++) add()
      const container = {
        options,
        destroyed: false,
        paused: false,
        forced: 0,
        canvas: { size: { width: 1000, height: 800 } },
        actualOptions: { interactivity: (options.interactivity as object) ?? undefined, particles: { move: { speed: 1 as number | { min: number; max: number } }, groups: { near: { move: { speed: 2.5 } } } } },
        particles: {
          get count() {
            return list.length
          },
          filter: (fn: (p: Flake) => boolean) => list.filter(fn),
          addParticle: (at: { x: number; y: number }, _options: unknown, group?: string) => add(group, at),
          removeQuantity(quantity: number, group?: string) {
            for (let i = list.length - 1, removed = 0; i >= 0 && removed < quantity; i--) if (list[i]!.group === group) (list.splice(i, 1), removed++)
          }
        },
        pause() {
          container.paused = true
        },
        play(force?: boolean) {
          container.paused = false
          if (force) container.forced++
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

const hosts = () => document.body.querySelectorAll('div[data-season-fx]').length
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

  it('layers sit above the content at z-index 40, or the one given, and ignore the pointer', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const host = document.body.querySelector<HTMLElement>('div[data-season-fx]')!
    expect(host.style.zIndex).toBe('40')
    expect(host.style.pointerEvents).toBe('none')
    expect(host.style.position).toBe('fixed')

    fx!.setOptions({ zIndex: 5 })
    await flush()
    expect([...document.body.querySelectorAll<HTMLElement>('div[data-season-fx]')].some((h) => h.style.zIndex === '5')).toBe(true)
  })

  it('tells its listeners about level, mute and option changes, and keeps the due season while muted', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const seen: string[] = []
    const stop = fx!.on((state) => seen.push(`${state.intensity}/${state.muted}`))
    fx!.setIntensity(0.8)
    fx!.setMuted(true)
    expect(fx!.season).toBeNull()
    expect(fx!.scheduled).toBe('christmas')
    fx!.setOptions({ season: 'easter' })
    expect(seen).toEqual(['0.8/false', '0.8/true', '0.8/true'])
    expect(fx!.scheduled).toBe('easter')
    stop()
    fx!.setMuted(false)
    expect(seen).toHaveLength(3)
  })

  it('a season switch keeps the flakes where they were and cross-fades the layers', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const old = [...engine.live][0]!
    old.particles.filter(() => true).forEach((p, i) => Object.assign(p.position, { x: 5 + i, y: 7 + i }))
    fx!.setOptions({ season: 'easter' })
    await flush()
    const next = [...engine.live].find((c) => c !== old)!
    // Easter holds 18 flakes on a wide window, all of them where the first 18 Christmas flakes were.
    const moved = next.particles.filter(() => true)
    expect(moved).toHaveLength(18)
    moved.forEach((p, i) => expect(p.position).toEqual({ x: 5 + i, y: 7 + i }))
    expect(hosts()).toBe(2)
    await fade()
    expect(engine.live.has(old)).toBe(false)
    expect(hosts()).toBe(1)
  })

  it('a second switch before the first has loaded still starts from the first field', async () => {
    const engine = makeEngine(5)
    start(engine)
    await flush()
    const first = [...engine.live][0]!
    first.particles.filter(() => true).forEach((p, i) => Object.assign(p.position, { x: 100 + i, y: 3 }))
    fx!.setOptions({ season: 'easter' })
    fx!.setOptions({ season: 'valentine' })
    await flush()
    const last = [...engine.live].find((c) => c !== first)!
    expect(last.particles.filter(() => true)[0]!.position).toEqual({ x: 100, y: 3 })
  })

  it('the speed eases from the old one to the new over the fade', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const old = [...engine.live][0]!
    const speedOf = (c: Fake) => c.particles.filter(() => true)[0] as unknown as { retina: { moveSpeed: number } }
    speedOf(old).retina.moveSpeed = 4
    fx!.setOptions({ season: 'easter' })
    await flush()
    const next = [...engine.live].find((c) => c !== old)!
    expect(speedOf(next).retina.moveSpeed).toBeCloseTo(4, 3)
    await vi.advanceTimersByTimeAsync(FADE_MS + 50)
    expect(speedOf(next).retina.moveSpeed).toBeCloseTo(1, 3)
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
    const host = document.body.querySelector<HTMLElement>('div[data-season-fx]')!
    fx!.setMuted(true)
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
    const host = document.body.querySelector<HTMLElement>('div[data-season-fx]')!
    expect(host.style.opacity).toBe('1')
    fx!.setMuted(true)
    expect(host.style.opacity).toBe('0')
    expect(host.style.transition).toContain(`${FADE_MS}ms`)
  })

  it('persists level and mute under the key, and reads them back on the next visit', async () => {
    const engine = makeEngine()
    start(engine, { storageKey: 'mySwitch' })
    await flush()
    fx!.setIntensity(0.8)
    fx!.setMuted(true)
    expect(JSON.parse(localStorage.getItem('mySwitch')!)).toEqual({ intensity: 0.8, level: 0.8, muted: true })
    fx!.destroy()
    const again = makeEngine()
    start(again, { storageKey: 'mySwitch' })
    await flush()
    expect(again.live.size).toBe(0)
    expect(fx!.muted).toBe(true)
    expect(fx!.intensity).toBe(0.8)
    fx!.setMuted(false)
    await flush()
    expect(again.live.size).toBe(1)
  })

  it('reads an old stored "off" as muted at the default level', async () => {
    localStorage.setItem('seasonFx', 'off')
    const engine = makeEngine()
    start(engine)
    await flush()
    expect(engine.live.size).toBe(0)
    expect(fx!.muted).toBe(true)
    expect(fx!.intensity).toBe(0.5)
    fx!.setMuted(false)
    await flush()
    expect(flakesIn(engine.live)).toBe(REFERENCE)
  })

  it('off then on gives flakes again, fading in from 0', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    fx!.setMuted(true)
    await fade()
    fx!.setMuted(false)
    await flush()
    expect(engine.live.size).toBe(1)
    expect(flakesIn(engine.live)).toBe(REFERENCE)
    expect(hosts()).toBe(1)
  })

  it('off, on, off, on in quick succession ends on, with one layer and flakes', async () => {
    const engine = makeEngine(3)
    start(engine)
    await flush()
    for (const muted of [true, false, true, false]) fx!.setMuted(muted)
    await flush()
    await fade()
    expect(fx!.muted).toBe(false)
    expect(engine.live.size).toBe(1)
    expect(flakesIn(engine.live)).toBe(REFERENCE)
    expect(hosts()).toBe(1)
  })

  it('off, on, off in quick succession ends off with nothing left', async () => {
    const engine = makeEngine(3)
    start(engine)
    await flush()
    for (const muted of [true, false, true]) fx!.setMuted(muted)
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
    fx!.setMuted(true)
    fx!.setMuted(false)
    await flush()
    await fade()
    expect(engine.all.length).toBe(2)
    expect(engine.live.size).toBe(1)
    expect(hosts()).toBe(1)
  })

  it('reports each change once, with both values', () => {
    const onChange = vi.fn()
    start(makeEngine(), { onChange })
    fx!.setMuted(true)
    fx!.setMuted(true)
    fx!.setIntensity(0.3)
    expect(onChange.mock.calls).toEqual([[{ intensity: 0.5, muted: true }], [{ intensity: 0.3, muted: false }]])
  })
})

// The expected count at a level, from the same table the look is built from.
const countAt = (intensity: number) => ({ far: Math.round(70 * intensity * 2), near: Math.round(30 * intensity * 2) })
const nearIn = (live: Set<Fake>) => [...live][0]!.particles.filter((p) => (p as unknown as { group?: string }).group === 'near').length

describe('intensity', () => {
  it('0 mutes: fades out and leaves no container after the fade', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    fx!.setIntensity(0)
    expect(fx!.muted).toBe(true)
    await vi.advanceTimersByTimeAsync(FADE_MS - 1)
    expect(engine.live.size).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.live.size).toBe(0)
    expect(hosts()).toBe(0)
  })

  it('a higher level speeds the flakes up live, a lower one slows them back to the reference', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const [container] = [...engine.live]
    const speeds = () => container!.particles.filter(() => true).map((p) => (p as unknown as { retina: { moveSpeed: number } }).retina.moveSpeed)
    const [far] = speeds()
    const added = vi.spyOn(container!.particles, 'addParticle')
    fx!.setIntensity(1)
    const groupOptions = (container!.actualOptions as unknown as { particles: { groups: { near: object } } }).particles.groups.near
    const nearCalls = added.mock.calls.filter(([, , group]) => group === 'near')
    expect(nearCalls.length).toBeGreaterThan(0)
    expect(nearCalls.every(([, own]) => own === groupOptions)).toBe(true)
    expect(speeds()[0]).toBeCloseTo(far! * 3.5, 5)
    const near = (container!.actualOptions as unknown as { particles: { groups: { near: { move: { speed: number } } } } }).particles.groups.near
    expect(near.move.speed).toBeCloseTo(2.5 * 3.5, 5)
    fx!.setIntensity(0.5)
    expect(speeds()[0]).toBeCloseTo(far!, 5)
    // Below the reference level only the count falls.
    fx!.setIntensity(0.2)
    expect(speeds()[0]).toBeCloseTo(far!, 5)
  })

  it('0.2 then 1 grows the particle count on the same container, no restart', async () => {
    const engine = makeEngine()
    start(engine, { intensity: 0.2 })
    await flush()
    const [container] = [...engine.live]
    expect(flakesIn(engine.live)).toBe(countAt(0.2).far + countAt(0.2).near)
    const spots = container!.particles.filter(() => true).map((p) => ({ ...p.position }))
    fx!.setIntensity(1)
    expect(engine.all.length).toBe(1)
    expect([...engine.live][0]).toBe(container)
    expect(container!.destroyed).toBe(false)
    expect(flakesIn(engine.live)).toBe(countAt(1).far + countAt(1).near)
    expect(nearIn(engine.live)).toBe(countAt(1).near)
    // The flakes that were there have not moved: nothing was reseeded.
    expect(container!.particles.filter(() => true).slice(0, spots.length).map((p) => ({ ...p.position }))).toEqual(spots)
  })

  it('lowering the level removes flakes, per group, on the same container', async () => {
    const engine = makeEngine()
    start(engine, { intensity: 1 })
    await flush()
    fx!.setIntensity(0.25)
    expect(engine.all.length).toBe(1)
    expect(flakesIn(engine.live)).toBe(countAt(0.25).far + countAt(0.25).near)
    expect(nearIn(engine.live)).toBe(countAt(0.25).near)
  })

  it('quick slider moves end at the count of the last value', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    for (const value of [0.1, 0.9, 0.3, 1, 0.05, 0.6, 0.35, 0.7]) fx!.setIntensity(value)
    expect(engine.all.length).toBe(1)
    expect(flakesIn(engine.live)).toBe(countAt(0.7).far + countAt(0.7).near)
    expect(nearIn(engine.live)).toBe(countAt(0.7).near)
  })

  it('a level set while the engine is still loading is applied once it is in', async () => {
    const engine = makeEngine(10)
    start(engine)
    for (let i = 0; i < 5; i++) await Promise.resolve()
    fx!.setIntensity(0.9)
    await flush()
    expect(engine.live.size).toBe(1)
    expect(flakesIn(engine.live)).toBe(countAt(0.9).far + countAt(0.9).near)
  })

  it('rising from 0 fades the effect back in at the remembered level', async () => {
    const engine = makeEngine()
    start(engine, { intensity: 0.8 })
    await flush()
    fx!.setIntensity(0)
    await fade()
    expect(engine.live.size).toBe(0)
    fx!.setIntensity(0.4)
    await flush()
    expect(fx!.muted).toBe(false)
    expect(engine.live.size).toBe(1)
    expect(flakesIn(engine.live)).toBe(countAt(0.4).far + countAt(0.4).near)
  })

  it('mute then unmute restores the prior level', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    fx!.setIntensity(0.8)
    fx!.setMuted(true)
    await fade()
    expect(engine.live.size).toBe(0)
    expect(fx!.intensity).toBe(0.8)
    fx!.setMuted(false)
    await flush()
    expect(fx!.intensity).toBe(0.8)
    expect(flakesIn(engine.live)).toBe(countAt(0.8).far + countAt(0.8).near)
  })

  it('turning it to 0 counts as muted, and unmuting returns to the last non-zero level', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    fx!.setIntensity(0.6)
    fx!.setIntensity(0)
    await fade()
    expect(fx!.muted).toBe(true)
    expect(fx!.intensity).toBe(0)
    fx!.setMuted(false)
    await flush()
    expect(fx!.intensity).toBe(0.6)
    expect(flakesIn(engine.live)).toBe(countAt(0.6).far + countAt(0.6).near)
  })

  it('dragging the level above 0 while muted unmutes', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    fx!.setMuted(true)
    await fade()
    fx!.setIntensity(0.3)
    await flush()
    expect(fx!.muted).toBe(false)
    expect(engine.live.size).toBe(1)
    expect(flakesIn(engine.live)).toBe(countAt(0.3).far + countAt(0.3).near)
  })

  it('the default level equals the reference look, and density still multiplies', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    expect(flakesIn(engine.live)).toBe(REFERENCE)
    fx!.setOptions({ density: 2 })
    await flush()
    expect(flakesIn(engine.live)).toBe(REFERENCE * 2)
  })
})

describe('a loop that stopped drawing', () => {
  const STALL_CHECK_MS = 2000

  it('is started again while the page is visible, and left alone while the flakes move or the tab is hidden', async () => {
    const engine = makeEngine()
    start(engine)
    await flush()
    const container = [...engine.live][0]!
    const flake = container.particles.filter(() => true)[0]!

    // Two checks with the flakes where they were: the second one sees the stall.
    await vi.advanceTimersByTimeAsync(STALL_CHECK_MS * 2)
    expect(container.forced).toBe(1)

    // Moving flakes are a running loop.
    for (let i = 0; i < 3; i++) {
      flake.position.y += 5
      await vi.advanceTimersByTimeAsync(STALL_CHECK_MS)
    }
    expect(container.forced).toBe(1)

    // A hidden tab draws nothing by design.
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    await vi.advanceTimersByTimeAsync(STALL_CHECK_MS * 3)
    delete (document as { hidden?: boolean }).hidden
    expect(container.forced).toBe(1)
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
  const snowOf = (c: Fake) => decodeURIComponent((c.options.particles!.shape as unknown as { options: { image: { src: string }[] } }).options.image[0]!.src)

  it('colours the flakes from the tokens passed in', async () => {
    const engine = makeEngine()
    start(engine, { tokens: { snow: '#112233' } })
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('fill="#112233"')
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

  it('gives a near-white page sky blue snow, a grey page white snow, and a dark one the pale snow, none with a rim', async () => {
    document.documentElement.style.removeProperty('--season-snow')
    document.body.style.background = 'rgb(244, 247, 251)'
    const engine = makeEngine()
    start(engine)
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('fill="#b0def8"')
    expect(snowOf([...engine.live][0]!)).not.toContain('stroke')
    document.body.style.background = 'rgb(203, 213, 225)'
    fx!.refreshTokens()
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('fill="#ffffff"')
    expect(snowOf([...engine.live][0]!)).not.toContain('stroke')
    document.body.style.background = 'rgb(15, 23, 42)'
    fx!.refreshTokens()
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('fill="#f8fafc"')
    expect(snowOf([...engine.live][0]!)).not.toContain('stroke')
    document.body.style.background = ''
  })

  it('keeps a snow colour the page chose free of the light rim', async () => {
    document.documentElement.style.setProperty('--season-snow', '#445566')
    document.body.style.background = '#ffffff'
    const engine = makeEngine()
    start(engine)
    await flush()
    expect(snowOf([...engine.live][0]!)).not.toContain('stroke')
    document.body.style.background = ''
  })

  it('tokens set to undefined put the colours back to the page variables', async () => {
    const engine = makeEngine()
    document.documentElement.style.setProperty('--season-snow', '#abcdef')
    start(engine, { tokens: { snow: '#111111' } })
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('#111111')
    fx!.setOptions({ tokens: undefined })
    await flush()
    expect(snowOf([...engine.live][0]!)).toContain('#abcdef')
    expect(snowOf([...engine.live][0]!)).not.toContain('#111111')
  })
})

describe('look options', () => {
  it('seasons: a date season outside the list starts nothing, a forced one still does, and a change applies live', async () => {
    const engine = makeEngine()
    start(engine, { seasons: ['halloween'] })
    await flush()
    expect(fx!.season).toBeNull()
    expect(engine.live.size).toBe(0)
    fx!.setOptions({ seasons: ['halloween', 'christmas'] })
    await flush()
    expect(fx!.season).toBe('christmas')
    fx!.setOptions({ seasons: [] })
    await flush()
    expect(fx!.season).toBeNull()
    fx!.setOptions({ seasons: { except: ['halloween'] } })
    await flush()
    expect(fx!.season).toBe('christmas')
    fx!.setOptions({ seasons: { except: ['christmas'] } })
    await flush()
    expect(fx!.season).toBeNull()
    fx!.setOptions({ season: 'easter' })
    await flush()
    expect(fx!.season).toBe('easter')
  })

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

  it('flakes picks the shapes and restarts the look only when the list changes', async () => {
    const engine = makeEngine()
    start(engine, { flakes: ['round', 'lace-1'] })
    await flush()
    const shapes = () => ((([...engine.live][0]!.options.particles!.shape as unknown) as { options: { image: unknown[] } }).options.image.length)
    const colours = shapes() / 2
    expect(colours).toBeGreaterThan(0)
    const first = [...engine.live][0]!
    fx!.setOptions({ flakes: ['round', 'lace-1'] })
    await flush()
    expect([...engine.live][0]).toBe(first)
    fx!.setOptions({ flakes: 'round' })
    await flush()
    expect(shapes()).toBe(colours)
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
    fx!.setMuted(true)
    fx!.destroy()
    expect(engine.live.size).toBe(0)
    expect(hosts()).toBe(0)
    await fade()
    expect(engine.all.every((c) => c.destroyed)).toBe(true)
  })
})

describe('band', () => {
  const host = () => document.body.querySelector<HTMLElement>('div[data-season-fx]')!

  it('is a strip of bandHeight at the top of the page that fades out before its bottom edge, with no piles', async () => {
    const engine = makeEngine()
    start(engine, { area: 'band', bandHeight: 200, piles: true })
    await flush()
    expect(host().style.position).toBe('absolute')
    expect(host().style.height).toBe('200px')
    expect(host().style.overflow).toBe('hidden')
    expect(host().style.maskImage || host().style.getPropertyValue('mask-image') || host().getAttribute('style')).toContain('linear-gradient')
    expect(document.querySelectorAll('canvas.season-fx-pile')).toHaveLength(0)
  })

  it('holds the page-sized share of flakes, not a full page of them', async () => {
    const page = makeEngine()
    start(page)
    await flush()
    const full = flakesIn(page.live)
    fx!.destroy()
    const band = makeEngine()
    start(band, { area: 'band', bandHeight: 240 })
    await flush()
    expect(flakesIn(band.live)).toBeLessThan(full / 2)
    expect(flakesIn(band.live)).toBeGreaterThan(0)
  })

  it('starts at the top of the anchor element', async () => {
    document.body.innerHTML = '<main id="a"></main>'
    document.getElementById('a')!.getBoundingClientRect = () => ({ top: 90 }) as DOMRect
    const engine = makeEngine()
    start(engine, { area: 'band', bandAnchor: '#a' })
    await flush()
    expect(host().style.top).toBe('90px')
  })

  it('goes back to a fixed full-page layer when set back to page', async () => {
    const engine = makeEngine()
    start(engine, { area: 'band' })
    await flush()
    fx!.setOptions({ area: 'page' })
    await flush()
    expect(host().style.position).toBe('fixed')
  })
})

describe('brand colours', () => {
  it('gives each flake one of several token colours, and a comma list from CSS splits outside rgb()', async () => {
    const engine = makeEngine()
    document.documentElement.style.setProperty('--season-snow', 'rgb(1, 2, 3), #abcdef')
    start(engine)
    await flush()
    const images = ((engine.all[0]!.options.particles!.shape as unknown as { options: { image: { src: string }[] } }).options.image).map((i) => decodeURIComponent(i.src))
    expect(images).toHaveLength(FLAKES.length * 2)
    expect(images.filter((svg) => svg.includes('fill="rgb(1, 2, 3)"'))).toHaveLength(FLAKES.length)
    expect(images.filter((svg) => svg.includes('fill="#abcdef"'))).toHaveLength(FLAKES.length)
  })

  it('adds a rim from the rim token in page mode too', async () => {
    const engine = makeEngine()
    start(engine, { tokens: { snow: ['#fff', '#08f'], snowRim: ['#ccc', '#04a'] } })
    await flush()
    const images = ((engine.all[0]!.options.particles!.shape as unknown as { options: { image: { src: string }[] } }).options.image).map((i) => decodeURIComponent(i.src))
    expect(images.filter((svg) => svg.includes('fill="#08f" stroke="#04a"'))).toHaveLength(FLAKES.length)
  })
})

describe('halloween', () => {
  const groups = (live: Set<Fake>) =>
    [...live][0]!.particles.filter(() => true).reduce<Record<string, number>>((n, p) => ({ ...n, [p.group ?? 'leaf']: (n[p.group ?? 'leaf'] ?? 0) + 1 }), {})

  it('flies a few bats and pumpkins among the leaves, and keeps the shares when the level moves', async () => {
    const engine = makeEngine()
    start(engine, { season: 'halloween' })
    await flush()
    expect(groups(engine.live)).toEqual({ leaf: 18, bat: 5, pumpkin: 3 })
    fx!.setIntensity(1)
    expect(groups(engine.live)).toEqual({ leaf: 36, bat: 10, pumpkin: 6 })
    fx!.setIntensity(0.5)
    expect(groups(engine.live)).toEqual({ leaf: 18, bat: 5, pumpkin: 3 })
  })

  it('colours bats and pumpkins from the page, rebuilding them when the colours change', async () => {
    document.documentElement.style.setProperty('--season-bat', '#111111')
    const engine = makeEngine()
    start(engine, { season: 'halloween' })
    await flush()
    const bat = () => (engine.all.at(-1)!.options.particles!.groups as any).bat.shape.options.bat.color
    expect(bat()).toBe('#111111')
    document.documentElement.style.setProperty('--season-bat', '#222222')
    fx!.refreshTokens()
    await flush()
    expect(bat()).toBe('#222222')
    expect(engine.live.size).toBe(1)
  })
})

describe('garland', () => {
  const garlands = () => [...document.querySelectorAll<HTMLElement>('[data-season-garland]')]

  it('hangs along the top at Christmas only, without waiting for the engine', async () => {
    start(makeEngine())
    expect(garlands()).toHaveLength(1)
    expect(garlands()[0]!.parentElement).toBe(document.body)
    expect(garlands()[0]!.style.position).toBe('fixed')
    expect(garlands()[0]!.style.pointerEvents).toBe('none')
    fx!.setOptions({ season: 'easter' })
    await fade()
    expect(garlands()).toHaveLength(0)
    fx!.setOptions({ season: 'christmas' })
    expect(garlands()).toHaveLength(1)
  })

  it('goes with mute and comes back, and is gone with destroy', async () => {
    start(makeEngine())
    await flush()
    fx!.setMuted(true)
    await fade()
    expect(garlands()).toHaveLength(0)
    fx!.setMuted(false)
    expect(garlands()).toHaveLength(1)
    fx!.destroy()
    expect(garlands()).toHaveLength(0)
  })

  it('is left out with `garland: false` and under reduced motion', async () => {
    start(makeEngine(), { garland: false })
    expect(garlands()).toHaveLength(0)
    fx!.setOptions({ garland: true })
    expect(garlands()).toHaveLength(1)
    setMedia('(prefers-reduced-motion: reduce)', true)
    expect(garlands()).toHaveLength(0)
  })

  it('hangs inside the named element and gives it its own position back', async () => {
    // happy-dom has no default `position`; a browser computes `static`.
    document.body.innerHTML = '<style>header { position: static }</style><header></header>'
    const header = document.querySelector('header')!
    start(makeEngine(), { garland: 'header' })
    expect(garlands()[0]!.parentElement).toBe(header)
    expect(header.style.position).toBe('relative')
    fx!.setOptions({ garland: false })
    await fade()
    expect(garlands()).toHaveLength(0)
    expect(header.style.position).toBe('')
  })

  it('falls back to the top of the page when the element is missing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    start(makeEngine(), { garland: '#nowhere' })
    expect(garlands()[0]!.parentElement).toBe(document.body)
    expect(warn).toHaveBeenCalled()
  })
})
