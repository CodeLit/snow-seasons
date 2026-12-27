import { describe, expect, it } from 'vitest'
import { FLIP_MIN, skipEdgeOn } from '../src/flip'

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
