import { describe, expect, it } from 'vitest'
import { buildOptions } from '../src/looks.js'
import { SEASONS } from '../src/season.js'

describe('buildOptions', () => {
  // tsParticles integrates move.drift as a constant acceleration, so any value makes flakes speed up without bound.
  it.each(SEASONS)('sets no move.drift in %s', (season) => {
    for (const wide of [false, true]) {
      const options = buildOptions({ season, wide, density: 1, size: 1, speed: 1, cursor: true, snow: '#fff', hover: false })
      expect(JSON.stringify(options)).not.toContain('drift')
    }
  })
})
