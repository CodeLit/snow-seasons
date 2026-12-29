import { describe, expect, it } from 'vitest'
import { FLAKES, FLAKE_GLYPHS, flakeSources, pickFlakes } from '../src/glyphs'
import { buildOptions } from '../src/looks'

describe('flake glyphs', () => {
  it('gives every glyph every brand colour, with a thin rim only when asked for', () => {
    const plain = flakeSources(['#111111', '#222222', '#ffffff']).map((s) => decodeURIComponent(s.src))
    expect(plain).toHaveLength(3 * FLAKES.length)
    expect(plain.some((svg) => svg.includes('stroke'))).toBe(false)
    const rimmed = flakeSources(['#111111', '#ffffff'], ['#000000', '#999999']).map((s) => decodeURIComponent(s.src))
    expect(rimmed.filter((svg) => svg.includes('fill="#ffffff" stroke="#999999"'))).toHaveLength(FLAKES.length)
    expect(rimmed.filter((svg) => svg.includes('fill="#111111" stroke="#000000"'))).toHaveLength(FLAKES.length)
  })

  it('has the six outlines, each with the colour baked into a data URI', () => {
    const sources = flakeSources(['#123456'], [], 'lace')
    expect(FLAKE_GLYPHS).toHaveLength(6)
    expect(sources).toHaveLength(6)
    for (const { src, width } of sources) {
      expect(src.startsWith('data:image/svg+xml')).toBe(true)
      expect(decodeURIComponent(src)).toContain('fill="#123456"')
      expect(width).toBeGreaterThan(30)
    }
    expect(new Set(sources.map((s) => s.src)).size).toBe(6)
  })

  it('hands every flake the whole set to pick from, with a random spin and the far and near ranges', () => {
    const options = buildOptions({ season: 'christmas', wide: true, density: 1, size: 1, speed: 1, cursor: false, images: flakeSources(['#fff']), hover: false })
    const particles = options.particles as any
    expect(particles.shape.options.image).toHaveLength(FLAKES.length)
    expect(particles.rotate).toMatchObject({ value: { min: 0, max: 360 }, direction: 'random', animation: { enable: true, speed: 7 } })
    expect(particles.size.value).toEqual({ min: 2, max: 4 })
    expect(particles.opacity.value).toEqual({ min: 0.3, max: 0.55 })
    expect(particles.groups.near.size.value).toEqual({ min: 5, max: 9 })
    expect(particles.groups.near.opacity.value).toEqual({ min: 0.6, max: 0.9 })
  })

  describe('the shapes a flakes value asks for', () => {
    const ids = (want?: Parameters<typeof pickFlakes>[0]) => pickFlakes(want).map((flake) => flake.id)

    it('takes one kind, a group of them, or a list, and keeps the order of the shapes', () => {
      expect(ids('round')).toEqual(['round'])
      expect(ids('simple')).toEqual(['simple'])
      expect(ids('lace')).toEqual(['lace-1', 'lace-2', 'lace-3', 'lace-4', 'lace-5', 'lace-6'])
      expect(ids(['lace-3', 'round'])).toEqual(['round', 'lace-3'])
      expect(ids(['round', 'lace'])).toHaveLength(7)
    })

    it('gives every shape for mixed, for nothing, and for what it does not know', () => {
      for (const want of ['mixed', undefined, [], ['nope' as 'round']] as Parameters<typeof pickFlakes>[0][]) expect(ids(want)).toHaveLength(FLAKES.length)
    })

    it('draws each shape in every colour with its rim, the round one included', () => {
      const svgs = flakeSources(['#ffffff', '#b0def8'], ['#111111', '#222222'], 'round').map((s) => decodeURIComponent(s.src))
      expect(svgs).toHaveLength(2)
      expect(svgs[1]).toContain('fill="#b0def8" stroke="#222222"')
    })
  })
})
