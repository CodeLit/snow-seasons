import type { Container, Particle } from '@tsparticles/engine'

/** How near a click has to be to a flake's edge, in CSS px. */
export const MELT_REACH = 12
/** The most a pointer may travel between press and release and still be a click, in CSS px. */
export const CLICK_SLOP = 6
export const MELT_MS = 400

/** What melts snow: a click or tap on a flake, a pointer passing over snow, a text selection over a pile. */
export type MeltTrigger = 'click' | 'hover' | 'select'
export type MeltOption = boolean | MeltTrigger | MeltTrigger[]

const LEGACY = { click: ['click', 'select'], hover: ['click', 'hover', 'select'] } as const

/** The triggers a `melt` option stands for. `true` and the 0.x strings keep their meaning; an array picks exactly those. */
export const meltTriggers = (melt: MeltOption = true): readonly MeltTrigger[] =>
  melt === true ? LEGACY.click : !melt ? [] : Array.isArray(melt) ? melt : melt === 'select' ? ['select'] : LEGACY[melt]

const gapTo = (p: Particle, ratio: number, x: number, y: number) =>
  Math.hypot((p.position.x + p.offset.x) / ratio - x, (p.position.y + p.offset.y) / ratio - y) - p.getRadius() / ratio

/** The flake whose edge is nearest to the viewport point and within MELT_REACH of it. Positions are canvas px; `ratio` is the pixel ratio. */
export const flakeAt = (container: Container, x: number, y: number): Particle | undefined => {
  const ratio = container.retina.pixelRatio
  // A band layer does not start at the viewport's corner.
  const origin = container.canvas?.domElement?.getBoundingClientRect()
  x -= origin?.left ?? 0
  y -= origin?.top ?? 0
  let best: Particle | undefined
  let bestGap = MELT_REACH
  // One pass over the field at the moment of the click: with the density the layer has (about a hundred) a spatial index buys nothing.
  for (const p of container.particles.filter(() => true)) {
    const gap = gapTo(p, ratio, x, y)
    if (gap <= bestGap) {
      best = p
      bestGap = gap
    }
  }
  return best
}

/** Every flake whose edge is within MELT_REACH of the viewport point. */
export const flakesAt = (container: Container, x: number, y: number): Particle[] => {
  const ratio = container.retina.pixelRatio
  const origin = container.canvas?.domElement?.getBoundingClientRect()
  return container.particles.filter((p) => !p.destroyed && gapTo(p, ratio, x - (origin?.left ?? 0), y - (origin?.top ?? 0)) <= MELT_REACH)
}

const melting = new WeakSet<Particle>()

/** Shrinks and fades the flake, then removes it. A zero duration removes it at once. */
export const melt = (particle: Particle, ms: number, done: () => void) => {
  if (melting.has(particle)) return
  melting.add(particle)
  const size = particle.size.value
  const opacity = particle.opacity?.value ?? 1
  const start = performance.now()
  const tick = (now: number) => {
    const left = ms > 0 ? 1 - Math.min(1, (now - start) / ms) : 0
    if (left > 0 && !particle.destroyed) {
      particle.size.value = size * left
      if (particle.opacity) particle.opacity.value = opacity * left
      return void requestAnimationFrame(tick)
    }
    if (!particle.destroyed) particle.destroy()
    done()
  }
  tick(start)
}

export interface HoverMelt {
  on: () => boolean
  /** Called with the pointer's page coordinates, once per frame at most, for what else melts under it (the piles). */
  also: (x: number, y: number) => void
  /** Hover melting is for a pointer that hovers; a finger melts by tapping. */
  fine?: MediaQueryList
}

/**
 * Melts the flake under a click or tap, and with `hover` also every flake the pointer passes over. Listens on the document in the
 * capture phase and passively, and never stops or prevents anything, so the page's own handlers see every event.
 * Returns the function that removes the listeners.
 */
export const startMelt = (
  getContainer: () => Container | undefined,
  enabled: () => boolean,
  ms: () => number,
  onMelted: () => void,
  hover?: HoverMelt
): (() => void) => {
  const fine = hover && (hover.fine ?? window.matchMedia('(pointer: fine)'))
  type Point = { x: number; y: number }
  let at: Point | undefined
  // Where the last sweep ended: a pointer moves further than a frame's reach when it is fast or the page is slow, so the path between is swept too.
  let from: Point | undefined
  let scheduled = false
  const sweep = () => {
    scheduled = false
    const point = at
    at = undefined
    if (!point || !hover?.on()) return (from = undefined)
    const container = getContainer()
    const start = from ?? point
    from = point
    const steps = Math.max(1, Math.ceil(Math.hypot(point.x - start.x, point.y - start.y) / MELT_REACH))
    for (let i = 1; i <= steps; i++) {
      const x = start.x + ((point.x - start.x) * i) / steps
      const y = start.y + ((point.y - start.y) * i) / steps
      if (container) flakesAt(container, x, y).forEach((flake) => melt(flake, ms(), onMelted))
      hover.also(x + window.scrollX, y + window.scrollY)
    }
  }
  const move = (e: PointerEvent) => {
    if (!hover?.on() || !fine?.matches || e.pointerType === 'touch') return (from = undefined)
    at = { x: e.clientX, y: e.clientY }
    if (!scheduled) {
      scheduled = true
      requestAnimationFrame(sweep)
    }
  }
  let down: { id: number; x: number; y: number } | undefined
  const press = (e: PointerEvent) => (down = e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY } : undefined)
  const release = (e: PointerEvent) => {
    const start = down
    down = undefined
    const container = getContainer()
    if (!start || start.id !== e.pointerId || !container || !enabled()) return
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > CLICK_SLOP) return
    const flake = flakeAt(container, e.clientX, e.clientY)
    if (flake) melt(flake, ms(), onMelted)
  }
  const cancel = () => (down = undefined)
  const options = { capture: true, passive: true }
  document.addEventListener('pointerdown', press, options)
  document.addEventListener('pointerup', release, options)
  document.addEventListener('pointercancel', cancel, options)
  document.addEventListener('pointermove', move, options)
  return () => {
    document.removeEventListener('pointermove', move, options)
    document.removeEventListener('pointerdown', press, options)
    document.removeEventListener('pointerup', release, options)
    document.removeEventListener('pointercancel', cancel, options)
  }
}
