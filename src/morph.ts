import type { Container } from '@tsparticles/engine'
import { DECOR } from './looks.js'

/** Where a flake was and how it moved, so the next season's flake can carry on from there. */
export interface Spot {
  x: number
  y: number
  vx: number
  vy: number
  speed: number
}

export const snapshot = (container: Container): Spot[] =>
  container.particles
    .filter((p) => !p.destroyed && !DECOR.has(p.group))
    .map((p) => ({ x: p.position.x, y: p.position.y, vx: p.velocity.x, vy: p.velocity.y, speed: p.retina.moveSpeed }))

/**
 * Puts the first particles of a fresh container where the old ones were, moving the same way, then eases their speed to
 * the new season's over `ms`. Particles past the old count keep the random spot the engine gave them. Returns the stop function.
 */
export const carryOver = (container: Container, from: Spot[], ms: number, now: () => number = Date.now): (() => void) => {
  const pairs = container.particles
    .filter((p) => !p.destroyed && !DECOR.has(p.group))
    .slice(0, from.length)
    .map((p, i) => ({ p, was: from[i]!, to: p.retina.moveSpeed }))
  for (const { p, was } of pairs) {
    p.position.x = was.x
    p.position.y = was.y
    p.velocity.x = was.vx
    p.velocity.y = was.vy
  }
  const start = now()
  let frame = 0
  const step = () => {
    const t = ms > 0 ? Math.min(1, (now() - start) / ms) : 1
    const eased = t * t * (3 - 2 * t)
    for (const { p, was, to } of pairs) p.retina.moveSpeed = was.speed + (to - was.speed) * eased
    if (t < 1) frame = requestAnimationFrame(step)
  }
  step()
  return () => cancelAnimationFrame(frame)
}
