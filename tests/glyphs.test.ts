import { describe, expect, it } from 'vitest'
import { FLAKE_GLYPHS, flakeSources } from '../src/glyphs'
import { buildOptions } from '../src/looks'

describe('flake glyphs', () => {
  it('gives every glyph every brand colour, with a thin rim only when asked for', () => {
    const plain = flakeSources(['#111111', '#222222', '#ffffff']).map((s) => decodeURIComponent(s.src))
    expect(plain).toHaveLength(18)
    expect(plain.some((svg) => svg.includes('stroke'))).toBe(false)
    const rimmed = flakeSources(['#111111', '#ffffff'], ['#000000', '#999999']).map((s) => decodeURIComponent(s.src))
    expect(rimmed.filter((svg) => svg.includes('fill="#ffffff" stroke="#999999"'))).toHaveLength(6)
    expect(rimmed.filter((svg) => svg.includes('fill="#111111" stroke="#000000"'))).toHaveLength(6)
  })

  it('has the six outlines, each with the colour baked into a data URI', () => {
    const sources = flakeSources(['#123456'])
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
    expect(particles.shape.options.image).toHaveLength(6)
    expect(particles.rotate).toMatchObject({ value: { min: 0, max: 360 }, direction: 'random', animation: { enable: true, speed: 7 } })
    expect(particles.size.value).toEqual({ min: 2, max: 4 })
    expect(particles.opacity.value).toEqual({ min: 0.3, max: 0.55 })
    expect(particles.groups.near.size.value).toEqual({ min: 5, max: 9 })
    expect(particles.groups.near.opacity.value).toEqual({ min: 0.6, max: 0.9 })
  })
})
