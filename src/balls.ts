import { CLICK_SLOP } from './melt.js'

// Snowballs: press on a pile and drag to scoop a ball out of it, let go to throw it. Own code, written from the idea.
export const MIN_R = 5
export const MAX_R = 36
const GRAVITY = 2200
/** Share of the speed kept after a bounce off a box, and off the walls of the viewport. */
const BOUNCE = 0.55
/** An impact slower than this (px/s) does not bounce, so a ball comes to rest instead of trembling. */
const STOP_SPEED = 60
/** Two balls closing faster than this (px/s) burst into crumbs. */
export const BURST_SPEED = 450
/** Speed lost per second while a ball is in contact with something, so it rolls to a stop. */
const ROLL_DRAG = 4
const REST_SPEED = 40
const REST_MS = 2500
const MELT_AWAY_MS = 500
export const MAX_BALLS = 6
const CRUMB_MS = 700
const STEP_MS = 8
const THROW_WINDOW_MS = 100
const THROW_MAX = 2400
/** How far past its edge a ball still takes the snow of a pile it rolls over, in CSS px. */
const SWEEP_REACH = 6

export type Rect = { left: number; top: number; right: number; bottom: number }
export type Bounds = { width: number; height: number }
export type Ball = {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  fill: string
  held: boolean
  /** False while the ball is still inside the box it came out of: it passes through until it is clear. */
  free: boolean
  /** How long it has lain still, in ms; past REST_MS it melts away over MELT_AWAY_MS. */
  rest: number
  gone: number
}
export type Crumb = { x: number; y: number; vx: number; vy: number; r: number; age: number; fill: string }
export type World = { balls: Ball[]; crumbs: Crumb[] }
type Sample = { t: number; x: number; y: number }

/** What the balls need from the piles, in viewport coordinates. */
export interface Ground {
  /** Whether a press here is on snow. */
  snowAt(x: number, y: number): boolean
  /** Takes the snow around a point off its pile: its volume (px²) and the fill it had; undefined when the point is not on snow. */
  scoop(x: number, y: number): { volume: number; fill: string } | undefined
  /** Takes the snow a circle touches; returns its volume. */
  sweep(x: number, y: number, r: number): number
  /** The boxes a ball bounces off. */
  solids(): Rect[]
}

export const radiusFor = (volume: number) => Math.min(MAX_R, Math.max(MIN_R, Math.sqrt(volume / Math.PI)))
export const grow = (r: number, volume: number) => Math.min(MAX_R, Math.sqrt(r * r + volume / Math.PI))

/** Velocity (px/s) of the pointer over the last THROW_WINDOW_MS; zero when the samples span too little time to tell. */
export const throwVelocity = (samples: Sample[], now: number): [number, number] => {
  const recent = samples.filter((s) => now - s.t <= THROW_WINDOW_MS)
  const [a, b] = [recent[0], recent[recent.length - 1]]
  if (!a || !b || b.t - a.t < 16) return [0, 0]
  const k = 1000 / (b.t - a.t)
  const [vx, vy] = [(b.x - a.x) * k, (b.y - a.y) * k]
  const scale = Math.min(1, THROW_MAX / Math.hypot(vx, vy))
  return [vx * scale, vy * scale]
}

const nearest = (ball: Ball, box: Rect) => {
  const dx = ball.x - Math.min(Math.max(ball.x, box.left), box.right)
  const dy = ball.y - Math.min(Math.max(ball.y, box.top), box.bottom)
  return { dx, dy, d: Math.hypot(dx, dy) }
}

// Reflects the velocity along a unit normal, or stops it there when the impact is too soft to bounce.
const reflect = (ball: Ball, nx: number, ny: number) => {
  const vn = ball.vx * nx + ball.vy * ny
  if (vn >= 0) return
  const k = -vn < STOP_SPEED ? 1 : 1 + BOUNCE
  ball.vx -= k * vn * nx
  ball.vy -= k * vn * ny
}

const burst = (world: World, ball: Ball, random: () => number) => {
  for (let i = 0, n = 5 + Math.round(ball.r / 4); i < n; i++) {
    const angle = random() * Math.PI * 2
    const speed = 80 + random() * 220
    world.crumbs.push({ x: ball.x, y: ball.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60, r: 1 + random() * 2, age: 0, fill: ball.fill })
  }
}

const move = (world: World, h: number, solids: Rect[], { width, height }: Bounds, random: () => number) => {
  const burst_: Ball[] = []
  for (const ball of world.balls) {
    if (ball.held) continue
    ball.vy += GRAVITY * h
    ball.x += ball.vx * h
    ball.y += ball.vy * h
    let touching = false
    if (!ball.free) ball.free = !solids.some((box) => nearest(ball, box).d < ball.r)
    else {
      for (const box of solids) {
        const { dx, dy, d } = nearest(ball, box)
        if (d >= ball.r) continue
        // The centre got inside the box (the page scrolled under it): out through the top.
        const [nx, ny] = d > 0 ? [dx / d, dy / d] : [0, -1]
        const out = d > 0 ? ball.r - d : ball.r + (ball.y - box.top)
        ball.x += nx * out
        ball.y += ny * out
        reflect(ball, nx, ny)
        touching = true
      }
    }
    for (const [axis, size, nx, ny] of [['x', width, 1, 0], ['y', height, 0, 1]] as const) {
      if (ball[axis] < ball.r) {
        ball[axis] = ball.r
        reflect(ball, nx, ny)
        touching = true
      } else if (ball[axis] > size - ball.r) {
        ball[axis] = size - ball.r
        reflect(ball, -nx, -ny)
        touching = true
      }
    }
    if (touching) {
      ball.vx *= 1 - ROLL_DRAG * h
      ball.vy *= 1 - ROLL_DRAG * h
    }
    ball.rest = touching && Math.hypot(ball.vx, ball.vy) < REST_SPEED ? ball.rest + h * 1000 : 0
    if (ball.rest >= REST_MS) ball.gone += h * 1000
  }
  const loose = world.balls.filter((ball) => !ball.held)
  for (let i = 0; i < loose.length; i++) {
    for (let j = i + 1; j < loose.length; j++) {
      const [a, b] = [loose[i]!, loose[j]!]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d = Math.hypot(dx, dy)
      if (d >= a.r + b.r || d === 0) continue
      const [nx, ny] = [dx / d, dy / d]
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
      if (closing > BURST_SPEED) {
        burst_.push(a, b)
        continue
      }
      const [ma, mb] = [a.r * a.r, b.r * b.r]
      const push = (a.r + b.r - d) / 2
      a.x -= nx * push
      a.y -= ny * push
      b.x += nx * push
      b.y += ny * push
      if (closing <= 0) continue
      const j_ = ((1 + BOUNCE) * closing) / (1 / ma + 1 / mb)
      a.vx -= (j_ / ma) * nx
      a.vy -= (j_ / ma) * ny
      b.vx += (j_ / mb) * nx
      b.vy += (j_ / mb) * ny
    }
  }
  for (const ball of new Set(burst_)) burst(world, ball, random)
  world.balls = world.balls.filter((ball) => !burst_.includes(ball) && ball.gone < MELT_AWAY_MS)
  for (const crumb of world.crumbs) {
    crumb.vy += GRAVITY * h
    crumb.x += crumb.vx * h
    crumb.y += crumb.vy * h
    crumb.age += h * 1000
  }
  world.crumbs = world.crumbs.filter((crumb) => crumb.age < CRUMB_MS && crumb.y < height)
}

/** Moves the balls and crumbs on by `ms`, in steps short enough that the fastest ball never moves more than the smallest radius at once, so nothing passes through a ball or a box. */
export const advance = (world: World, ms: number, solids: Rect[], bounds: Bounds, random: () => number = Math.random) => {
  const fastest = Math.max(0, ...world.balls.map((ball) => Math.hypot(ball.vx, ball.vy)))
  const steps = Math.max(1, Math.ceil(ms / STEP_MS), Math.ceil((fastest * ms) / 1000 / MIN_R))
  for (let i = 0; i < steps; i++) move(world, ms / steps / 1000, solids, bounds, random)
}

const draw = (ctx: CanvasRenderingContext2D, world: World, edge: string, ratio: number) => {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.shadowColor = edge
  ctx.shadowBlur = ratio
  ctx.shadowOffsetY = ratio
  for (const { x, y, r, fill, gone } of world.balls) {
    ctx.globalAlpha = 1 - gone / MELT_AWAY_MS
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(x, y, r * (1 - (gone / MELT_AWAY_MS) * 0.5), 0, Math.PI * 2)
    ctx.fill()
  }
  for (const { x, y, r, fill, age } of world.crumbs) {
    ctx.globalAlpha = 1 - age / CRUMB_MS
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

/**
 * Listens on the document, in the capture phase and passively where it can, and never stops an event, so the page's own handlers see all of
 * them; while a press that began on snow is down, text selection and native drags are off, so the ball is not a selection.
 * `enabled` is read at every press and every frame: when it turns false the balls vanish at once.
 * Returns the function that removes the listeners and the balls.
 */
export const startBalls = (ground: () => Ground | undefined, edge: () => string, enabled: () => boolean, zIndex: () => number): (() => void) => {
  const world: World = { balls: [], crumbs: [] }
  let canvas: HTMLCanvasElement | undefined
  let frame = 0
  let last = 0
  let press: { id: number; x: number; y: number; ball?: Ball; samples: Sample[] } | undefined

  const clear = () => {
    cancelAnimationFrame(frame)
    frame = 0
    world.balls = []
    world.crumbs = []
    canvas?.remove()
    canvas = undefined
  }
  const tick = (now: number) => {
    frame = 0
    if (!enabled()) return clear()
    const g = ground()
    const bounds = { width: window.innerWidth, height: window.innerHeight }
    advance(world, Math.min(50, now - last), g?.solids() ?? [], bounds)
    last = now
    for (const ball of world.balls) if (g && ball.rest < REST_MS) ball.r = grow(ball.r, g.sweep(ball.x, ball.y, ball.r + SWEEP_REACH))
    if (!world.balls.length && !world.crumbs.length) return clear()
    const ratio = window.devicePixelRatio || 1
    if (!canvas) {
      canvas = document.createElement('canvas')
      canvas.className = 'season-fx-balls'
      canvas.setAttribute('aria-hidden', 'true')
      document.body.append(canvas)
    }
    canvas.style.cssText = `position:fixed;left:0;top:0;width:${bounds.width}px;height:${bounds.height}px;pointer-events:none;z-index:${zIndex()}`
    if (canvas.width !== Math.ceil(bounds.width * ratio) || canvas.height !== Math.ceil(bounds.height * ratio)) {
      canvas.width = Math.ceil(bounds.width * ratio)
      canvas.height = Math.ceil(bounds.height * ratio)
    }
    draw(canvas.getContext('2d')!, world, edge(), ratio)
    frame = requestAnimationFrame(tick)
  }
  const run = () => {
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  const block = (e: Event) => e.preventDefault()
  // A touch that began on snow must not scroll the page. The listener is not passive, so it is only there while such a touch is down.
  const holdTouch = (e: TouchEvent) => e.cancelable && e.preventDefault()
  // A drag that scooped snow must not also count as a click on what it started from (a heading inside a link).
  const swallow = (e: Event) => {
    e.preventDefault()
    e.stopPropagation()
    unswallow()
  }
  let swallowTimer = 0
  const unswallow = () => {
    clearTimeout(swallowTimer)
    document.removeEventListener('click', swallow, true)
  }
  const end = () => {
    press = undefined
    document.removeEventListener('selectstart', block, true)
    document.removeEventListener('dragstart', block, true)
    document.removeEventListener('touchmove', holdTouch, true)
  }
  const begin = (e: PointerEvent) => {
    unswallow()
    if (press || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || !enabled()) return
    if (!ground()?.snowAt(e.clientX, e.clientY)) return
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, samples: [] }
    document.addEventListener('selectstart', block, true)
    document.addEventListener('dragstart', block, true)
    if (e.pointerType === 'touch') document.addEventListener('touchmove', holdTouch, { capture: true, passive: false })
  }
  const drag = (e: PointerEvent) => {
    if (!press || press.id !== e.pointerId) return
    if (!press.ball) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) <= CLICK_SLOP) return
      const scooped = ground()?.scoop(press.x, press.y)
      if (!scooped) return end()
      const oldest = world.balls.find((b) => b.rest < REST_MS)
      if (world.balls.length >= MAX_BALLS && oldest) oldest.rest = REST_MS
      press.ball = { x: e.clientX, y: e.clientY, vx: 0, vy: 0, r: radiusFor(scooped.volume), fill: scooped.fill, held: true, free: false, rest: 0, gone: 0 }
      world.balls.push(press.ball)
      document.addEventListener('click', swallow, true)
      getSelection()?.removeAllRanges()
      run()
    }
    press.ball.x = e.clientX
    press.ball.y = e.clientY
    press.samples.push({ t: performance.now(), x: e.clientX, y: e.clientY })
  }
  const drop = (e: PointerEvent) => {
    if (!press || press.id !== e.pointerId) return
    const { ball, samples } = press
    if (ball) {
      ball.held = false
      if (e.type === 'pointerup') [ball.vx, ball.vy] = throwVelocity(samples, performance.now())
    }
    end()
    // The click follows the release in the same task; the timer only drops the listener when no click comes (a touch drag).
    if (ball) swallowTimer = window.setTimeout(unswallow, 100)
  }
  const options = { capture: true, passive: true }
  document.addEventListener('pointerdown', begin, options)
  document.addEventListener('pointermove', drag, options)
  document.addEventListener('pointerup', drop, options)
  document.addEventListener('pointercancel', drop, options)
  return () => {
    document.removeEventListener('pointerdown', begin, options)
    document.removeEventListener('pointermove', drag, options)
    document.removeEventListener('pointerup', drop, options)
    document.removeEventListener('pointercancel', drop, options)
    end()
    unswallow()
    clear()
  }
}
