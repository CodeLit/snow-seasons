import { describe, expect, it } from 'vitest'
import { ART_LOOKS, buildOptions, groupCounts, paceScale, type BuildInput } from '../src/looks.js'
import { SEASONS } from '../src/season.js'

const input: BuildInput = { season: 'christmas', wide: true, density: 1, size: 1, speed: 1, cursor: true, images: [], hover: false }
const ART_SEASONS = SEASONS.filter((season) => season !== 'christmas')

describe('buildOptions', () => {
  // tsParticles integrates move.drift as a constant acceleration, so any value makes flakes speed up without bound.
  it.each(SEASONS)('sets no move.drift in %s', (season) => {
    for (const wide of [false, true]) expect(JSON.stringify(buildOptions({ ...input, season, wide }))).not.toContain('drift')
  })

  // The old emoji shape rendered differently on every platform: every season draws images from art.ts or glyphs.ts.
  it.each(SEASONS)('draws %s from images, never emoji', (season) => {
    expect(JSON.stringify(buildOptions({ ...input, season }).particles)).not.toContain('emoji')
    expect((buildOptions({ ...input, season }).particles as any).shape.type).toBe('image')
  })

  it.each(ART_SEASONS)('%s tumbles through roll only where its look says so', (season) => {
    const particles = buildOptions({ ...input, season }).particles as any
    // Hearts stay upright, the rest turn as they fall.
    expect(particles.rotate.animation.enable).toBe(season !== 'valentine')
    expect(particles.roll?.enable ?? false).toBe(ART_LOOKS[season].roll)
  })

  it('keeps confetti small and sparser than the snow', () => {
    const snow = groupCounts('christmas', true, 1)
    expect(groupCounts('carnaval', true, 1).far).toBeLessThan(snow.far + snow.near)
    expect(ART_LOOKS.carnaval.wide.size.max).toBeLessThanOrEqual(8)
  })
})

describe('paceScale', () => {
  it('is flat up to the default level and reaches 3.5 times the reference at full', () => {
    expect(paceScale(0.1)).toBe(paceScale(0.5))
    expect(paceScale(1) / paceScale(0.5)).toBeCloseTo(3.5, 5)
    expect(paceScale(0.75)).toBeGreaterThan(paceScale(0.5))
    expect(paceScale(0.75)).toBeLessThan(paceScale(1))
  })
})
