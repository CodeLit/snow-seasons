// @vitest-environment happy-dom
import type { Container } from '@tsparticles/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FADE_MS, startCaps } from '../src/caps'
import { keysOf, load, save } from '../src/keep'

let boxed = true
let getContext: () => unknown

const ctx2d = () => ({
  setTransform() {},
  clearRect() {},
  fillRect() {},
  fillText() {},
  measureText: () => ({ fontBoundingBoxAscent: 10 }),
  getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
})

const heading = (text = 'Hello') => {
  const h = document.createElement('h1')
  h.textContent = text
  h.style.position = 'static'
  document.body.append(h)
  return h
}
const piles = () => document.querySelectorAll('.season-fx-pile').length
const start = () => startCaps(() => undefined as Container | undefined, 'h1', 'rgba(0,0,0,.3)', () => false)

beforeEach(() => {
  vi.useFakeTimers()
  boxed = true
  getContext = ctx2d
  document.body.innerHTML = ''
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => (boxed ? 120 : 0))
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => (boxed ? 30 : 0))
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: 120, height: 30, left: 0, top: 0, right: 120, bottom: 30 }) as DOMRect)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => getContext()) as never)
  vi.spyOn(Range.prototype, 'getClientRects').mockImplementation((() => [{ left: 0, top: 0 }]) as never)
})
afterEach(() => vi.useRealTimers())

describe('heading piles', () => {
  it('masks a letter with a mark as its base letter, so the mark is no surface', () => {
    const painted: string[] = []
    getContext = () => ({ ...ctx2d(), fillText: (text: string) => painted.push(text) })
    heading('Снег, который остаётся 한글')
    start().stop()
    expect(painted).toEqual(['Снег,', 'которыи', 'остается', '한글'])
  })

  it('puts a kept pile back on the heading, over its width, and keeps it kept', () => {
    sessionStorage.clear()
    const h = heading()
    // The stored pile is 30 columns wide; the heading has 60 (120 px).
    save('session', 'christmas', new Map([[keysOf([h]).get(h)!, new Float32Array(30).fill(2)]]))
    const container = { retina: { pixelRatio: 1 }, canvas: { size: { width: 120 } }, particles: { filter: () => [] } } as unknown as Container
    getContext = () => ({ ...ctx2d(), beginPath() {}, moveTo() {}, quadraticCurveTo() {}, lineTo() {}, closePath() {}, fill() {} })
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    const caps = startCaps(() => container, 'h1', 'rgba(0,0,0,.3)', () => false, () => 1, () => 0, { mode: 'session', season: 'christmas' })
    frames.splice(0).forEach((cb) => cb(0))
    caps.stop()
    vi.unstubAllGlobals()
    const again = load('session', 'christmas').get(keysOf([h]).get(h)!)!
    expect(again).toHaveLength(60)
    expect(Math.max(...again)).toBeCloseTo(2, 1)
  })

  it('saves a heading\'s snow as it leaves the page, and gives it to a heading that arrives under the same key', () => {
    sessionStorage.clear()
    const h = heading()
    const key = keysOf([h]).get(h)!
    save('session', 'christmas', new Map([[key, new Float32Array(60).fill(2)]]))
    const caps = startCaps(() => undefined as Container | undefined, 'h1', 'rgba(0,0,0,.3)', () => false, () => 1, () => 0, { mode: 'session', season: 'christmas' })
    // Nothing is stored now, and no pagehide comes: only the heading leaving can put its snow back.
    sessionStorage.clear()
    h.remove()
    vi.advanceTimersByTime(1000)
    expect(Math.max(...load('session', 'christmas').get(key)!)).toBeCloseTo(2, 1)
    const back = heading()
    vi.advanceTimersByTime(1000)
    sessionStorage.clear()
    back.remove()
    vi.advanceTimersByTime(1000)
    caps.stop()
    expect(Math.max(...load('session', 'christmas').get(key)!)).toBeCloseTo(2, 1)
  })

  it('lays pieces of the season\'s art, not a snow shape, when it is given images', () => {
    sessionStorage.clear()
    const h = heading()
    save('session', 'halloween', new Map([[keysOf([h]).get(h)!, new Float32Array(60).fill(3)]]))
    const container = { retina: { pixelRatio: 1 }, canvas: { size: { width: 120 } }, particles: { filter: () => [] } } as unknown as Container
    const calls: string[] = []
    const note = (name: string) => () => void calls.push(name)
    // Every pixel of the mask is ink, so each column is a surface.
    getContext = () => ({ ...ctx2d(), getImageData: (_x: number, _y: number, w: number, h2: number) => ({ data: new Uint8ClampedArray(w * h2 * 4).fill(255) }), save() {}, restore() {}, translate() {}, rotate() {}, drawImage: note('drawImage'), moveTo: note('moveTo'), quadraticCurveTo() {}, lineTo() {}, closePath() {}, fill() {}, beginPath() {} })
    vi.stubGlobal('Image', class { complete = true; naturalWidth = 24; onload?: () => void; set src(_: string) {} })
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    const caps = startCaps(() => container, 'h1', 'rgba(0,0,0,.3)', () => false, () => 1, () => 0, { mode: 'session', season: 'halloween' }, [{ src: 'x', width: 24, height: 24 }])
    frames.splice(0).forEach((cb) => cb(0))
    caps.stop()
    vi.unstubAllGlobals()
    expect(calls).toContain('drawImage')
    expect(calls).not.toContain('moveTo')
  })

  it('puts a roof on the matching box and lets a chunk of a full roof fall, bursting flakes where it lands', () => {
    sessionStorage.clear()
    const roof = document.createElement('div')
    roof.className = 'roof'
    document.body.append(roof)
    save('session', 'christmas', new Map([[keysOf([roof]).get(roof)!, new Float32Array(63).fill(10)]]))
    const flakes = [1, 2, 3, 4, 5].map(() => ({ destroyed: false, position: { x: 0, y: 0 }, offset: { x: 0, y: 0 }, getRadius: () => 3 }))
    const container = { destroyed: false, retina: { pixelRatio: 1 }, canvas: { size: { width: 120 } }, particles: { filter: (fn: (p: unknown) => boolean) => flakes.filter(fn) } } as unknown as Container
    getContext = () => ({ ...ctx2d(), beginPath() {}, moveTo() {}, quadraticCurveTo() {}, lineTo() {}, closePath() {}, fill() {} })
    const falls: Array<{ onfinish?: () => void }> = []
    // happy-dom has no Web Animations API
    ;(HTMLElement.prototype as unknown as { animate: unknown }).animate = () => {
      const fall = {}
      falls.push(fall)
      return fall
    }
    vi.spyOn(window, 'getComputedStyle').mockImplementation((() => ({ borderTopLeftRadius: '18px', fontSize: '16px' })) as never)
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    const caps = startCaps(() => container, '', 'rgba(0,0,0,.3)', () => false, () => 1, () => 0, { mode: 'session', season: 'christmas' }, undefined, '.roof')
    expect(roof.querySelector('canvas.season-fx-pile')).not.toBeNull()
    // Past the longest wait a roof can have, one frame later.
    vi.advanceTimersByTime(21_000)
    const now = performance.now()
    vi.spyOn(performance, 'now').mockReturnValue(now + 21_000)
    frames.splice(0).forEach((cb) => cb(21_000))
    expect(roof.querySelectorAll('.season-fx-chunk')).toHaveLength(1)
    falls[0]!.onfinish!()
    expect(roof.querySelector('.season-fx-chunk')).toBeNull()
    const moved = flakes.filter((f) => f.position.y !== 0).length
    expect(moved).toBeGreaterThanOrEqual(3)
    expect(moved).toBeLessThanOrEqual(5)
    caps.stop()
    vi.unstubAllGlobals()
    delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate
    // The six columns that came away are kept as bare.
    expect(load('session', 'christmas').get(keysOf([roof]).get(roof)!)!.filter((h) => h === 0).length).toBeGreaterThanOrEqual(6)
  })

  it('saves nothing when keeping is off', () => {
    sessionStorage.clear()
    heading()
    start().stop()
    expect(sessionStorage.getItem('seasonFxPiles')).toBeNull()
  })

  it('skips a heading that takes no room instead of throwing', () => {
    boxed = false
    getContext = () => {
      throw new Error('a hidden heading has no canvas to read')
    }
    heading()
    const caps = start()
    expect(piles()).toBe(0)
    caps.stop()
  })

  it('puts a canvas inside a visible heading and takes it, and the positioning, away on stop', () => {
    const h = heading()
    const caps = start()
    expect(piles()).toBe(1)
    expect(h.style.position).toBe('relative')
    caps.stop()
    expect(piles()).toBe(0)
    expect(h.style.position).toBe('')
  })

  it('fades the piles out over 0.8 s on a faded stop', () => {
    heading()
    const caps = start()
    caps.stop(true)
    const canvas = document.querySelector<HTMLElement>('.season-fx-pile')!
    expect(canvas.style.opacity).toBe('0')
    vi.advanceTimersByTime(FADE_MS)
    expect(piles()).toBe(0)
  })

  it('leaves nothing behind when it throws halfway: no canvas, no timer, no positioning', () => {
    const h = heading()
    heading('Another')
    getContext = () => {
      throw new Error('boom')
    }
    expect(start).toThrow('boom')
    expect(piles()).toBe(0)
    expect(h.style.position).toBe('')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not rebuild a heading while its text, font and size are unchanged', () => {
    heading()
    const caps = start()
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    vi.advanceTimersByTime(2000)
    expect(spy).not.toHaveBeenCalled()
    caps.stop()
  })

  it('does not scan while the page is being dragged, zoomed or scrolled', () => {
    heading()
    let busy = true
    const caps = startCaps(() => undefined, 'h1', 'red', () => busy)
    expect(piles()).toBe(0)
    busy = false
    vi.advanceTimersByTime(500)
    expect(piles()).toBe(1)
    caps.stop()
  })
})
