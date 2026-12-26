import { describe, expect, it } from 'vitest'
import { buildOptions, type BuildInput } from '../src/looks.js'
import { SEASONS } from '../src/season.js'

const input: BuildInput = { season: 'christmas', wide: true, density: 1, size: 1, speed: 1, cursor: true, snow: '#fff', pixelRatio: 1, hover: false }
const EMOJI_SEASONS = SEASONS.filter((season) => season !== 'christmas')

describe('buildOptions', () => {
  // tsParticles integrates move.drift as a constant acceleration, so any value makes flakes speed up without bound.
  it.each(SEASONS)('sets no move.drift in %s', (season) => {
    for (const wide of [false, true]) expect(JSON.stringify(buildOptions({ ...input, season, wide }))).not.toContain('drift')
  })

  // Colour emoji glyphs overflow the em box tsParticles caches them in, so the bitmap needs padding, in canvas px like the radius.
  it.each(EMOJI_SEASONS)('pads the %s emoji bitmap, twice as much at pixel ratio 2', (season) => {
    const padding = (pixelRatio: number) => (buildOptions({ ...input, season, pixelRatio }).particles as any).shape.options.emoji.padding
    expect(padding(1)).toBeGreaterThan(0)
    expect(padding(2)).toBeGreaterThanOrEqual(2 * padding(1) - 1)
  })
})
