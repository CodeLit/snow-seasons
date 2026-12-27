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
    clearRect: () => calls.push('clear'),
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
const flake = (x = 40, y = 17) => ({ position: { x, y }, lane: y, home: x, offset: { x: 0, y: 0 }, getRadius: () => 4 })
const field = (flakes: ReturnType<typeof flake>[]) => ({ retina: { pixelRatio: 1 }, canvas: { size: { width: 500, height: 400 } }, particles: { filter: (keep: () => boolean) => flakes.filter(keep) } }) as unknown as Container

const heading = (text = 'Hello', top = 0) => {
  const el = document.createElement('h1')
  el.dataset.top = String(top)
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
  const topOf = (el: Element | null | undefined) => Number((el as HTMLElement | null | undefined)?.dataset?.top ?? 0)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = topOf(this)
    return { left: 0, top, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: top + HEIGHT, x: 0, y: top, toJSON: () => ({}) }
  })
  vi.spyOn(Range.prototype, 'getClientRects').mockImplementation(function (this: Range) {
    return [{ left: 0, top: topOf(this.startContainer.parentElement) }] as unknown as DOMRectList
  })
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
    caps.setLook('#123456')
    for (let i = 0; i < 2; i++) frame()
    const canvas = el.querySelector('canvas') as unknown as { __ctx: ReturnType<typeof context> }
    expect(canvas.__ctx.shadowColor).toBe('#123456')
    caps.stop()
  })

  it("paints a pile in the page's snow colour where the heading is as light as the page, and in the default for its own background elsewhere", () => {
    const el = heading()
    const flakes = [...Array(6)].map(() => flake())
    const caps = startCaps(() => field(flakes), 'h1', '#fff', () => false)
    caps.setLook('#eee', { colour: '#123456', light: true })
    snowOn(flakes)
    const ctx = (el.querySelector('canvas') as unknown as { __ctx: ReturnType<typeof context> }).__ctx
    expect(ctx.fillStyle).toBe('#123456')
    // The page is dark, the heading sits on a light background: it gets the default for a light background (no painted colour counts as white).
    caps.setLook('#eee', { colour: '#123456', light: false })
    snowOn(flakes)
    expect(ctx.fillStyle).toBe('#cfe6f9')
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

  const inked = (el: Element) => {
    const calls = (el.querySelector('canvas') as unknown as { __ctx: ReturnType<typeof context> }).__ctx.calls
    return calls.slice(calls.lastIndexOf('clear')).includes('fill')
  }

  // Lands snow on every heading for a few frames; a spent flake respawns at random, so each one is put back over its own column.
  const snowOn = (flakes: ReturnType<typeof flake>[], frames = 6) => {
    for (let i = 0; i < frames; i++) {
      flakes.forEach((f) => ((f.position.x = f.home), (f.position.y = f.lane)))
      frame()
    }
  }

  // One range over the target headings. Its text rects are the given x spans on each heading's line, `dy` px lower to put them on another line.
  const select = (target: Element | Element[] | null, spans: Array<[number, number]> = [[0, WIDTH]], dy = 0) => {
    const targets = target ? [target].flat() : []
    const rects = targets.flatMap((el) => spans.map(([left, right]) => ({ left, right, top: Number((el as HTMLElement).dataset.top) + dy, bottom: Number((el as HTMLElement).dataset.top) + HEIGHT + dy })))
    vi.stubGlobal('getSelection', () => ({ rangeCount: targets.length ? 1 : 0, isCollapsed: !targets.length, getRangeAt: () => ({ intersectsNode: (node: Node) => targets.includes(node as Element), getClientRects: () => rects }) }))
    document.dispatchEvent(new Event('selectionchange'))
  }

  describe('melting', () => {
    it('selecting a heading melts its pile over the melt time and leaves the others', () => {
      const [a, b] = [heading('One'), heading('Two', 100)]
      const flakes = [...Array(10)].flatMap(() => [flake(), flake(40, 117)])
      const caps = startCaps(() => field(flakes), 'h1', '#fff', () => false, () => 1, () => 400)
      snowOn(flakes)
      expect(inked(a) && inked(b)).toBe(true)

      select(a)
      document.dispatchEvent(new Event('selectionchange'))
      frame(16)
      frame(100)
      expect(inked(a)).toBe(true)
      frame(300)
      expect(inked(a)).toBe(false)
      expect(inked(b)).toBe(true)
      caps.stop()
    })

    it('keeps a selected heading bare, and lets snow settle again once the selection moves away', () => {
      const el = heading()
      const flakes = [...Array(10)].map(() => flake())
      const caps = startCaps(() => field(flakes), 'h1', '#fff', () => false, () => 1, () => 0)
      snowOn(flakes)
      expect(inked(el)).toBe(true)
      select(el)
      document.dispatchEvent(new Event('selectionchange'))
      frame()
      snowOn(flakes)
      expect(inked(el)).toBe(false)

      select(null)
      document.dispatchEvent(new Event('selectionchange'))
      frame()
      snowOn(flakes)
      expect(inked(el)).toBe(true)
      caps.stop()
    })

    it('leaves a selected heading alone when selection melting is off', () => {
      const el = heading()
      const flakes = [...Array(10)].map(() => flake())
      const caps = startCaps(() => field(flakes), 'h1', '#fff', () => false, () => 1, () => 0, undefined, undefined, undefined, () => false)
      snowOn(flakes)
      select(el)
      document.dispatchEvent(new Event('selectionchange'))
      frame()
      snowOn(flakes)
      expect(inked(el)).toBe(true)
      caps.stop()
    })

    it('clears at once for a zero melt time (reduced motion), even while the page is busy', () => {
      const el = heading()
      const flakes = [flake(), flake(), flake()]
      let busy = false
      const caps = startCaps(() => field(flakes), 'h1', '#fff', () => busy, () => 1, () => 0)
      snowOn(flakes)
      busy = true
      select(el)
      document.dispatchEvent(new Event('selectionchange'))
      frame()
      expect(inked(el)).toBe(false)
      caps.stop()
    })

    describe('selecting part of a heading', () => {
      // Snow at both ends of a heading: a run drawn for each.
      const setup = (melt = 0) => {
        const els = [heading(), heading('Two', 100)]
        const flakes = [...Array(6)].flatMap(() => [flake(10), flake(70), flake(10, 117), flake(70, 117)])
        const caps = startCaps(() => field(flakes), 'h1', '#fff', () => false, () => 1, () => melt)
        snowOn(flakes, 10)
        const runs = (el: Element) => {
          const calls = (el.querySelector('canvas') as unknown as { __ctx: ReturnType<typeof context> }).__ctx.calls
          return calls.slice(calls.lastIndexOf('clear')).filter((c) => c === 'fill').length
        }
        return { els, flakes, caps, runs }
      }

      it('melts only the columns above the selected letters', () => {
        const { els, caps, runs } = setup()
        expect(runs(els[0]!)).toBe(2)
        select(els[0]!, [[0, 40]])
        frame()
        expect(runs(els[0]!)).toBe(1)
        expect(runs(els[1]!)).toBe(2)
        caps.stop()
      })

      it('melts the snow of each heading a selection crosses, over its own letters only', () => {
        const { els, caps, runs } = setup()
        select(els, [[60, 80]])
        frame()
        expect(els.map(runs)).toEqual([1, 1])
        caps.stop()
      })

      it('leaves the snow where the selected rect is on another line', () => {
        const { els, caps, runs } = setup()
        select(els[0]!, [[0, 80]], 60)
        frame()
        expect(runs(els[0]!)).toBe(2)
        caps.stop()
      })

      it('lets snow settle again on letters that leave the selection, and keeps new ones bare', () => {
        const { els, flakes, caps, runs } = setup()
        select(els[0]!, [[0, 40]])
        frame()
        snowOn(flakes)
        expect(runs(els[0]!)).toBe(1)
        select(els[0]!, [[60, 80]])
        frame()
        snowOn(flakes)
        expect(runs(els[0]!)).toBe(1)
        select(null)
        frame()
        snowOn(flakes)
        expect(runs(els[0]!)).toBe(2)
        caps.stop()
      })

      it('stops melting the letters let go of, and keeps what snow they have left', () => {
        const { els, caps, runs } = setup(400)
        select(els[0]!, [[0, 40]])
        frame(16)
        frame(100)
        select(els[0]!, [[60, 80]])
        frame(16)
        frame(600)
        expect(runs(els[0]!)).toBe(1)
        caps.stop()
      })
    })

    it('melts the columns near a point and leaves the rest of the pile', () => {
      const el = heading()
      const flakes = [...Array(6)].flatMap(() => [flake(10), flake(70)])
      const caps = startCaps(() => field(flakes), 'h1', '#fff', () => false, () => 1, () => 0)
      snowOn(flakes, 10)
      const runs = () => {
        const calls = (el.querySelector('canvas') as unknown as { __ctx: ReturnType<typeof context> }).__ctx.calls
        return calls.slice(calls.lastIndexOf('clear')).filter((c) => c === 'fill').length
      }
      expect(runs()).toBe(2)

      caps.meltAt(1000, 1000)
      expect(runs()).toBe(2)
      caps.meltAt(10, 20)
      expect(runs()).toBe(1)
      caps.meltAt(70, 20)
      expect(runs()).toBe(0)
      caps.stop()
    })
  })
})
