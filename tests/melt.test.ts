// @vitest-environment happy-dom
import type { Container, Particle } from '@tsparticles/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLICK_SLOP, MELT_REACH, flakeAt, melt, startMelt } from '../src/melt'

const flake = (x: number, y: number, radius = 4) => {
  const p = { position: { x, y }, offset: { x: 0, y: 0 }, size: { value: radius }, opacity: { value: 0.8 }, destroyed: false, getRadius: () => p.size.value, destroy: () => { p.destroyed = true } }
  return p as unknown as Particle & { destroyed: boolean }
}

const field = (flakes: Particle[], pixelRatio = 1) => ({ retina: { pixelRatio }, particles: { filter: (keep: (p: Particle) => boolean) => flakes.filter(keep) } }) as unknown as Container

const pointer = (type: string, x: number, y: number, init: PointerEventInit = {}) =>
  new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, bubbles: true, cancelable: true, ...init })

let frames: FrameRequestCallback[] = []
let clock = 0
beforeEach(() => {
  frames = []
  clock = 0
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
})
afterEach(() => vi.unstubAllGlobals())

const advance = (ms: number) => {
  clock += ms
  const due = frames
  frames = []
  due.forEach((cb) => cb(clock))
}

describe('flakeAt', () => {
  it('picks the nearest flake edge within reach, and nothing beyond it', () => {
    const near = flake(100, 100)
    const far = flake(108, 100)
    expect(flakeAt(field([far, near]), 101, 100)).toBe(near)
    expect(flakeAt(field([near]), 100 + 4 + MELT_REACH + 1, 100)).toBeUndefined()
  })

  it('reads positions in canvas px: scaled by the pixel ratio, shifted by the parallax offset', () => {
    const lean = flake(200, 200, 8)
    lean.offset.x = 20
    expect(flakeAt(field([lean], 2), 110, 100)).toBe(lean)
    expect(flakeAt(field([lean], 2), 90, 100)).toBeUndefined()
  })
})

describe('flakeAt in a band', () => {
  it('measures from the canvas corner, which is not the viewport corner', () => {
    const p = flake(100, 50, 8)
    const inBand = { ...field([p]), canvas: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 300 }) } } } as unknown as Container
    expect(flakeAt(inBand, 100, 350)).toBe(p)
    expect(flakeAt(inBand, 100, 50)).toBeUndefined()
  })
})

describe('melt', () => {
  it('shrinks and fades the flake over the duration, then removes it', () => {
    const p = flake(0, 0, 10)
    const done = vi.fn()
    melt(p, 400, done)
    advance(200)
    expect(p.size.value).toBeCloseTo(5)
    expect(p.opacity!.value).toBeCloseTo(0.4)
    expect(p.destroyed).toBe(false)
    advance(200)
    expect(p.destroyed).toBe(true)
    expect(done).toHaveBeenCalledOnce()
  })

  it('removes the flake at once for a zero duration (reduced motion)', () => {
    const p = flake(0, 0)
    const done = vi.fn()
    melt(p, 0, done)
    expect(p.destroyed).toBe(true)
    expect(done).toHaveBeenCalledOnce()
  })
})

describe('startMelt', () => {
  const click = (target: EventTarget, from: [number, number], to = from) => {
    target.dispatchEvent(pointer('pointerdown', ...from))
    target.dispatchEvent(pointer('pointerup', ...to))
  }

  it('melts the clicked flake, then asks for a replacement', () => {
    const hit = flake(100, 100)
    const miss = flake(300, 300)
    const refill = vi.fn()
    const stop = startMelt(() => field([hit, miss]), () => true, () => 0, refill)
    click(document.body, [102, 101])
    expect(hit.destroyed).toBe(true)
    expect(miss.destroyed).toBe(false)
    expect(refill).toHaveBeenCalledOnce()
    stop()
  })

  it('melts nothing when the pointer travelled: a drag is not a click', () => {
    const p = flake(100, 100)
    const stop = startMelt(() => field([p]), () => true, () => 0, vi.fn())
    click(document.body, [100, 100], [100 + CLICK_SLOP + 1, 100])
    expect(p.destroyed).toBe(false)
    stop()
  })

  it('melts nothing when switched off, without a container, or for a second finger', () => {
    const p = flake(100, 100)
    let on = false
    const stop = startMelt(() => field([p]), () => on, () => 0, vi.fn())
    click(document.body, [100, 100])
    expect(p.destroyed).toBe(false)
    on = true
    document.body.dispatchEvent(pointer('pointerdown', 100, 100, { isPrimary: false }))
    document.body.dispatchEvent(pointer('pointerup', 100, 100, { isPrimary: false }))
    expect(p.destroyed).toBe(false)
    stop()
    const idle = startMelt(() => undefined, () => true, () => 0, vi.fn())
    expect(() => click(document.body, [100, 100])).not.toThrow()
    idle()
  })

  it('never blocks the click: the page sees every event, unprevented', () => {
    const p = flake(100, 100)
    const seen: Event[] = []
    const button = document.createElement('button')
    document.body.append(button)
    button.addEventListener('pointerdown', (e) => seen.push(e))
    button.addEventListener('pointerup', (e) => seen.push(e))
    const stop = startMelt(() => field([p]), () => true, () => 0, vi.fn())
    click(button, [100, 100])
    expect(seen).toHaveLength(2)
    expect(seen.every((e) => !e.defaultPrevented)).toBe(true)
    stop()
  })

  it('stops listening once stopped', () => {
    const p = flake(100, 100)
    startMelt(() => field([p]), () => true, () => 0, vi.fn())()
    click(document.body, [100, 100])
    expect(p.destroyed).toBe(false)
  })
})
