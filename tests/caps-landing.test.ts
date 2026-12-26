// @vitest-environment happy-dom
import type { Container } from '@tsparticles/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startCaps } from '../src/caps'

const WIDTH = 80
const HEIGHT = 30

// happy-dom paints no pixels: every glyph pixel is faked as a solid band, so each column has a surface to land on.
const context = () => {
  const calls: string[] = []
  const ctx = {
    calls,
    font: '',
    letterSpacing: '',
    fillStyle: '',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    measureText: () => ({ fontBoundingBoxAscent: 20 }),
    fillText: vi.fn(),
    getImageData: (_x: number, _y: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(w * h * 4)
      for (let y = 20; y < h; y++) for (let x = 0; x < w; x++) data[(y * w + x) * 4 + 3] = 255
      return { data }
    },
    beginPath: () => calls.push('begin'),
    moveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: () => calls.push('fill')
  }
  return ctx
}

let contexts: ReturnType<typeof context>[] = []
let frames: FrameRequestCallback[] = []
let clock = 0
let observers: Array<{ cb: () => void; watched: Element[] }> = []

// The mask's glyph band starts 20 px down, so a flake at 17 sits just above it once the pile cap is added.
const flake = () => ({ position: { x: 40, y: 17 }, offset: { x: 0, y: 0 }, getRadius: () => 4 })
const field = (flakes: ReturnType<typeof flake>[]) => ({ retina: { pixelRatio: 1 }, canvas: { size: { width: 500, height: 400 } }, particles: { filter: (keep: () => boolean) => flakes.filter(keep) } }) as unknown as Container

const heading = (text = 'Hello') => {
  const el = document.createElement('h1')
  el.textContent = text
  document.body.append(el)
  return el
}

const frame = (ms = 200) => {
  clock += ms
  const due = frames
  frames = []
  due.forEach((cb) => cb(clock))
}

beforeEach(() => {
  contexts = []
  frames = []
  observers = []
  clock = 0
  vi.useFakeTimers()
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      entry: { cb: () => void; watched: Element[] }
      constructor(cb: () => void) {
        this.entry = { cb, watched: [] }
        observers.push(this.entry)
      }
      observe(el: Element) {
        this.entry.watched.push(el)
      }
      unobserve(el: Element) {
        this.entry.watched = this.entry.watched.filter((w) => w !== el)
      }
      disconnect() {
        this.entry.watched = []
      }
    }
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const existing = (this as unknown as { __ctx?: ReturnType<typeof context> }).__ctx
    if (existing) return existing as never
    const ctx = context()
    ;(this as unknown as { __ctx: typeof ctx }).__ctx = ctx
    contexts.push(ctx)
    return ctx as never
  })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(WIDTH)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(HEIGHT)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 0, y: 0, toJSON: () => ({}) })
  vi.spyOn(Range.prototype, 'getClientRects').mockReturnValue([{ left: 0, top: 0 }] as unknown as DOMRectList)
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({ position: 'static', font: '16px serif', fontStyle: 'normal', fontWeight: '400', fontSize: '16px', fontFamily: 'serif', letterSpacing: '0px', textTransform: 'none' } as CSSStyleDeclaration)
  document.body.innerHTML = ''
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('flakes landing on headings', () => {
  it('draws a pile once flakes land, and stops redrawing while busy', () => {
    const el = heading()
    let busy = false
    const flakes = [flake(), flake(), flake()]
    const caps = startCaps(() => field(flakes), 'h1', '#aaa', () => busy)
    const ctx = () => contexts.find((c) => (el.querySelector('canvas') as unknown as { __ctx?: unknown }).__ctx === c)!
    let respawned = 0
    for (let i = 0; i < 6; i++) {
      flakes.forEach((f) => (f.position.y = 17))
      frame()
      respawned += flakes.filter((f) => f.position.y === 0).length
    }
    expect(respawned).toBeGreaterThan(0)
    expect(ctx().calls).toContain('fill')
    expect(ctx().shadowColor).toBe('#aaa')

    busy = true
    const drawn = ctx().calls.length
    for (let i = 0; i < 4; i++) frame()
    expect(ctx().calls.length).toBe(drawn)
    caps.stop()
  })

  it('redraws with the new edge colour', () => {
    const el = heading()
    const flakes = [flake()]
    const caps = startCaps(() => field(flakes), 'h1', '#aaa', () => false)
    for (let i = 0; i < 4; i++) {
      flakes[0]!.position.y = 17
      frame()
    }
    caps.setEdge('#123456')
    for (let i = 0; i < 2; i++) frame()
    const canvas = el.querySelector('canvas') as unknown as { __ctx: ReturnType<typeof context> }
    expect(canvas.__ctx.shadowColor).toBe('#123456')
    caps.stop()
  })

  it('rebuilds a heading when its text changes and drops one that leaves the page', () => {
    const el = heading('One')
    const caps = startCaps(() => undefined, 'h1', '#fff', () => false)
    el.firstChild!.nodeValue = 'Two words'
    vi.advanceTimersByTime(600)
    expect(el.querySelectorAll('canvas')).toHaveLength(1)
    el.remove()
    vi.advanceTimersByTime(600)
    expect(document.querySelectorAll('canvas')).toHaveLength(0)
    caps.stop()
  })

  it('does nothing while the document is hidden', () => {
    heading()
    const caps = startCaps(() => undefined, 'h1', '#fff', () => false)
    document.querySelector('canvas')!.remove()
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    vi.advanceTimersByTime(600)
    delete (document as { hidden?: boolean }).hidden
    expect(document.querySelector('canvas')).toBeNull()
    caps.stop()
  })
})
