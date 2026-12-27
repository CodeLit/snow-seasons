import type { Engine as Tsp, IParticleUpdater, Particle } from '@tsparticles/engine'

/** The narrowest a tumbling piece gets, as a share of its size: edge-on it would be a 1 px stroke. */
export const FLIP_MIN = 0.35

const EDGE = Math.asin(FLIP_MIN)

/**
 * The roll angle with the near edge-on stretch skipped. The width of a piece is |cos(angle)|, so a piece rolling past
 * the half turn snaps over from `FLIP_MIN` to `-FLIP_MIN` of its width instead of lingering as a sliver.
 */
export const skipEdgeOn = (angle: number): number => {
  const into = (((angle - Math.PI / 2 + EDGE) % Math.PI) + Math.PI) % Math.PI
  return into < 2 * EDGE ? angle + 2 * EDGE - into : angle
}

const updater: IParticleUpdater = {
  init: () => undefined,
  isEnabled: (particle: Particle) => !particle.destroyed && !!particle.roll?.enable,
  update: (particle: Particle) => {
    if (particle.roll) particle.roll.angle = skipEdgeOn(particle.roll.angle)
  }
}

/** Registers the updater that keeps rolling pieces from going edge-on; it runs after the roll updater has turned them. */
export const loadFlip = (engine: Tsp) =>
  engine.pluginManager.register((e) => e.pluginManager.addParticleUpdater('flip', () => Promise.resolve(updater)))
