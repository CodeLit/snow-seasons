import { describe, expect, it } from 'vitest'
import type { Engine, IParticleUpdater, Particle } from '@tsparticles/engine'
import { FLIP_MIN, loadFlip, skipEdgeOn } from '../src/flip'

describe('skipEdgeOn', () => {
  it('never leaves a piece narrower than FLIP_MIN of its size', () => {
    for (let angle = 0; angle < 8 * Math.PI; angle += 0.001) {
      expect(Math.abs(Math.cos(skipEdgeOn(angle)))).toBeGreaterThanOrEqual(FLIP_MIN - 1e-9)
    }
  })

  it('leaves an angle that is wide enough alone, and only ever moves forward', () => {
    for (let angle = 0; angle < 4 * Math.PI; angle += 0.001) {
      const out = skipEdgeOn(angle)
      expect(out).toBeGreaterThanOrEqual(angle)
      if (Math.abs(Math.cos(angle)) > FLIP_MIN) expect(out).toBe(angle)
    }
  })

  it('snaps over the half turn in one step, to the far side of the edge-on stretch', () => {
    const out = skipEdgeOn(Math.PI / 2)
    expect(Math.cos(out)).toBeCloseTo(-FLIP_MIN, 6)
  })
})

describe('loadFlip', () => {
  const register = async () => {
    let updater: IParticleUpdater | undefined
    const pluginManager = { addParticleUpdater: (_: string, make: () => Promise<IParticleUpdater>) => void make().then((u) => (updater = u)) }
    await loadFlip({ pluginManager: { register: async (load: (e: unknown) => void) => load({ pluginManager }) } } as unknown as Engine)
    await Promise.resolve()
    return updater!
  }

  it('turns a rolling piece out of the edge-on stretch and leaves other pieces alone', async () => {
    const updater = await register()
    const rolling = { roll: { enable: true, angle: Math.PI / 2 } } as unknown as Particle
    const plain = { roll: { enable: false, angle: 0 } } as unknown as Particle
    expect(updater.isEnabled(rolling)).toBe(true)
    expect(updater.isEnabled(plain)).toBe(false)
    updater.update(rolling, { value: 16, factor: 1 })
    expect(Math.abs(Math.cos(rolling.roll!.angle))).toBeGreaterThanOrEqual(FLIP_MIN - 1e-9)
    expect(() => updater.update({} as Particle, { value: 16, factor: 1 })).not.toThrow()
    expect(() => updater.init({} as Particle)).not.toThrow()
  })
})
