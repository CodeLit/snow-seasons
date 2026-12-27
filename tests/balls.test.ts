// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BURST_SPEED, MAX_BALLS, MAX_R, MIN_R, advance, grow, radiusFor, startBalls, throwVelocity, type Ball, type Ground, type Rect, type World } from '../src/balls'

const bounds = { width: 400, height: 300 }
const ball = (over: Partial<Ball> = {}): Ball => ({ x: 200, y: 100, vx: 0, vy: 0, r: 10, fill: '#fff', held: false, free: true, rest: 0, gone: 0, ...over })
const world = (...balls: Ball[]): World => ({ balls, crumbs: [] })
const run = (w: World, ms: number, solids: Rect[] = []) => {
  for (let t = 0; t < ms; t += 16) advance(w, 16, solids, bounds, () => 0.5)
}

describe('radius', () => {
  it('follows the volume between the smallest and the largest ball', () => {
    expect(radiusFor(0)).toBe(MIN_R)
    expect(radiusFor(Math.PI * 100)).toBe(10)
    expect(radiusFor(1e9)).toBe(MAX_R)
    expect(grow(10, Math.PI * 300)).toBeCloseTo(20)
    expect(grow(30, 1e9)).toBe(MAX_R)
  })
})

describe('throwVelocity', () => {
  const at = (t: number, x: number, y: number) => ({ t, x, y })
  it('is the pointer speed over the last 100 ms', () => {
    expect(throwVelocity([at(0, 0, 0), at(950, 10, 10), at(1000, 60, 0)], 1000)).toEqual([1000, -200])
  })
  it('is zero when the samples span too little time, or there are none', () => {
    expect(throwVelocity([at(1000, 0, 0), at(1005, 50, 0)], 1010)).toEqual([0, 0])
    expect(throwVelocity([], 1000)).toEqual([0, 0])
  })
  it('is capped', () => {
    const [vx, vy] = throwVelocity([at(900, 0, 0), at(1000, 5000, 0)], 1000)
    expect(Math.hypot(vx, vy)).toBeCloseTo(2400)
  })
})

describe('advance', () => {
  it('drops a ball to the floor, bounces it lower each time and keeps it inside the viewport', () => {
    const w = world(ball({ y: 50 }))
    let peak = 0
    let landed = false
    for (let t = 0; t < 1500; t += 16) {
      advance(w, 16, [], bounds, () => 0.5)
      const b = w.balls[0]!
      expect(b.y).toBeLessThanOrEqual(bounds.height - b.r + 1e-6)
      if (b.y >= bounds.height - b.r - 1e-6) landed = true
      else if (landed) peak = Math.max(peak, bounds.height - b.r - b.y)
    }
    expect(landed).toBe(true)
    expect(peak).toBeGreaterThan(0)
    expect(peak).toBeLessThan(bounds.height - 50)
  })

  it('stays inside the side walls and the ceiling', () => {
    const w = world(ball({ x: 395, y: 5, vx: 900, vy: -900 }))
    run(w, 200)
    const b = w.balls[0]!
    expect(b.x).toBeLessThanOrEqual(bounds.width - b.r)
    expect(b.y).toBeGreaterThanOrEqual(b.r)
    expect(b.vx).toBeLessThan(0)
  })

  it('bounces off the top of a box and does not fall through', () => {
    const box = { left: 100, right: 300, top: 200, bottom: 240 }
    const w = world(ball({ y: 50 }))
    run(w, 1500, [box])
    const b = w.balls[0]!
    expect(b.y).toBeLessThanOrEqual(box.top - b.r + 1e-3)
  })

  it('passes through the box it came out of until it is clear of it, then bounces off boxes', () => {
    const box = { left: 100, right: 300, top: 100, bottom: 140 }
    const w = world(ball({ y: 120, free: false, vy: 300 }))
    run(w, 200, [box])
    expect(w.balls[0]!.y).toBeGreaterThan(120)
    run(w, 1500, [box])
    expect(w.balls[0]!.free).toBe(true)
    expect(w.balls[0]!.y).toBeGreaterThan(box.bottom)
  })

  it('pushes a ball out through the top when a box moves onto its centre', () => {
    const w = world(ball({ y: 120 }))
    advance(w, 8, [{ left: 100, right: 300, top: 100, bottom: 200 }], bounds, () => 0.5)
    expect(w.balls[0]!.y).toBeLessThan(100)
  })

  it('bursts two balls that meet hard into crumbs that fall and fade', () => {
    const w = world(ball({ x: 190, y: 150, vx: BURST_SPEED }), ball({ x: 212, y: 150, vx: -BURST_SPEED }))
    advance(w, 16, [], bounds, () => 0.5)
    expect(w.balls).toHaveLength(0)
    expect(w.crumbs.length).toBeGreaterThan(6)
    run(w, 800)
    expect(w.crumbs).toHaveLength(0)
  })

  it('does not let a fast ball pass through a small one lying in its way', () => {
    const w = world(ball({ x: 300, y: 150, r: 5 }), ball({ x: 100, y: 150, r: 5, vx: 2400 }))
    advance(w, 100, [], bounds, () => 0.5)
    expect(w.balls).toHaveLength(0)
    expect(w.crumbs.length).toBeGreaterThan(0)
  })

  it('bounces two balls that meet softly and keeps both', () => {
    const w = world(ball({ x: 190, y: 150, vx: 100 }), ball({ x: 205, y: 150 }))
    advance(w, 16, [], bounds, () => 0.5)
    expect(w.balls).toHaveLength(2)
    const [a, b] = w.balls
    expect(b!.vx).toBeGreaterThan(a!.vx)
    expect(Math.hypot(b!.x - a!.x, b!.y - a!.y)).toBeGreaterThanOrEqual(a!.r + b!.r - 1)
  })

  it('lets a held ball be, and melts a ball away once it has lain still', () => {
    const held = world(ball({ held: true, y: 20 }))
    run(held, 500)
    expect(held.balls[0]!.y).toBe(20)
    const still = world(ball({ y: 290 }))
    run(still, 2000)
    expect(still.balls).toHaveLength(1)
    run(still, 1500)
    expect(still.balls).toHaveLength(0)
  })
})

describe('startBalls', () => {
  let frames: Array<(t: number) => void> = []
  let now = 0
  const tick = (ms: number) => {
    now += ms
    const due = frames
    frames = []
    due.forEach((f) => f(now))
  }
  const ground = (over: Partial<Ground> = {}): Ground => ({
    snowAt: vi.fn(() => true),
    scoop: vi.fn(() => ({ volume: 200, fill: '#64748b' })),
    sweep: vi.fn(() => 0),
    solids: vi.fn(() => []),
    ...over
  })
  const pointer = (type: string, x: number, y: number, extra: PointerEventInit = {}) =>
    document.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, bubbles: true, ...extra }))
  const canvas = () => document.querySelector('canvas.season-fx-balls')
  let enabled = true
  let stop = () => {}

  beforeEach(() => {
    frames = []
    now = 1000
    enabled = true
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => frames.push(f))
    vi.stubGlobal('cancelAnimationFrame', () => (frames = []))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(new Proxy({}, { get: (_t, key) => (key === 'canvas' ? { width: 0, height: 0 } : () => {}), set: () => true }) as never)
  })
  afterEach(() => {
    stop()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })
  const start = (g: Ground | undefined) => (stop = startBalls(() => g, () => '#475569', () => enabled, () => 40))

  it('scoops on a drag from snow, shows the ball over the page, and throws it on release', () => {
    const g = ground()
    start(g)
    pointer('pointerdown', 100, 100)
    pointer('pointermove', 103, 100)
    expect(g.scoop).not.toHaveBeenCalled()
    pointer('pointermove', 140, 100)
    expect(g.scoop).toHaveBeenCalledWith(100, 100)
    tick(16)
    expect(canvas()).not.toBeNull()
    expect((canvas() as HTMLElement).style.zIndex).toBe('40')
    expect(g.sweep).toHaveBeenCalled()
    for (const x of [150, 160, 170, 180]) {
      now += 20
      pointer('pointermove', x, 100)
    }
    pointer('pointerup', 180, 100)
    for (let i = 0; i < 400; i++) tick(16)
    // It flew, lay still and melted away; the layer goes with it.
    expect(canvas()).toBeNull()
  })

  it('leaves a press that is not on snow, a plain click and a drag that finds no snow alone', () => {
    const none = ground({ snowAt: vi.fn(() => false) })
    start(none)
    pointer('pointerdown', 100, 100)
    pointer('pointermove', 200, 100)
    expect(none.scoop).not.toHaveBeenCalled()
    stop()

    const empty = ground({ scoop: vi.fn(() => undefined) })
    start(empty)
    pointer('pointerdown', 100, 100)
    pointer('pointermove', 200, 100)
    pointer('pointerup', 200, 100)
    tick(16)
    expect(canvas()).toBeNull()
  })

  it('keeps the page from selecting text or dragging a link while a press on snow is down, and only then', () => {
    start(ground())
    const selecting = () => document.dispatchEvent(new Event('selectstart', { cancelable: true }))
    expect(selecting()).toBe(true)
    pointer('pointerdown', 100, 100)
    expect(selecting()).toBe(false)
    pointer('pointerup', 100, 100)
    expect(selecting()).toBe(true)
  })

  it('swallows the one click that follows a scoop drag, and no other', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    start(ground())
    const seen = vi.fn()
    document.addEventListener('click', seen)
    const click = () => document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    const drag = () => {
      pointer('pointerdown', 100, 100)
      pointer('pointermove', 160, 100)
      pointer('pointerup', 160, 100)
    }
    // A press that never moved is an ordinary click.
    pointer('pointerdown', 100, 100)
    pointer('pointerup', 100, 100)
    expect(click()).toBe(true)
    drag()
    expect(click()).toBe(false)
    expect(click()).toBe(true)
    expect(seen).toHaveBeenCalledTimes(2)
    // No click came after a drag (a touch): the guard expires and the next click is the user's.
    drag()
    vi.advanceTimersByTime(100)
    expect(click()).toBe(true)
    // A new press drops the guard too.
    drag()
    pointer('pointerdown', 100, 100)
    pointer('pointerup', 100, 100)
    expect(click()).toBe(true)
    document.removeEventListener('click', seen)
    vi.useRealTimers()
  })

  it('ignores a second pointer, the right button and a disabled effect', () => {
    const g = ground()
    start(g)
    pointer('pointerdown', 100, 100, { button: 2 })
    pointer('pointerdown', 100, 100, { isPrimary: false })
    enabled = false
    pointer('pointerdown', 100, 100)
    expect(g.snowAt).not.toHaveBeenCalled()
  })

  it('drops the ball when the pointer is cancelled, and makes the balls vanish when the effect is turned off', () => {
    start(ground())
    pointer('pointerdown', 100, 100)
    pointer('pointermove', 160, 100)
    tick(16)
    pointer('pointercancel', 160, 100)
    tick(16)
    expect(canvas()).not.toBeNull()
    enabled = false
    tick(16)
    expect(canvas()).toBeNull()
  })

  it('takes the oldest ball away when too many are in play, and works without a ground', () => {
    start(ground())
    for (let i = 0; i <= MAX_BALLS; i++) {
      pointer('pointerdown', 100, 100)
      pointer('pointermove', 160, 100)
      pointer('pointerup', 160, 100)
    }
    tick(16)
    expect(canvas()).not.toBeNull()
    stop()
    expect(canvas()).toBeNull()
    start(undefined)
    pointer('pointerdown', 100, 100)
    expect(canvas()).toBeNull()
  })

  it('holds a touch from scrolling the page, only while the touch is down', () => {
    start(ground())
    const moving = () => {
      const event = new Event('touchmove', { cancelable: true })
      document.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(moving()).toBe(false)
    pointer('pointerdown', 100, 100, { pointerType: 'touch' })
    expect(moving()).toBe(true)
    pointer('pointerup', 100, 100, { pointerType: 'touch' })
    expect(moving()).toBe(false)
  })
})
