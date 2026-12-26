import { describe, expect, it } from 'vitest'
import { artSources } from '../src/art'
import { ICONS } from '../src/icons'

const decode = (src: string) => decodeURIComponent(src.slice(src.indexOf(',') + 1))

describe('artSources', () => {
  it.each([
    ['halloween', 12],
    ['valentine', 3],
    ['easter', 10],
    ['carnaval', 8]
  ] as const)('%s offers every shape in every palette colour (%i images)', (season, total) => {
    expect(artSources(season)).toHaveLength(total)
  })

  it('draws real SVG with a colour baked in, never an emoji or a placeholder', () => {
    for (const season of ['halloween', 'valentine', 'easter', 'carnaval'] as const) {
      for (const { src, width, height } of artSources(season)) {
        const svg = decode(src)
        expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 \d+ \d+"/)
        expect(svg).toMatch(/fill="#[0-9a-f]{6}"/)
        expect(svg).not.toContain('currentColor')
        expect(width).toBeGreaterThan(0)
        expect(height).toBeGreaterThan(0)
      }
    }
  })

  it('uses the generated icon paths for bats, leaves, hearts and blossoms', () => {
    expect(decode(artSources('valentine')[0]!.src)).toContain(ICONS.heart[0])
    expect(decode(artSources('halloween')[0]!.src)).toContain(ICONS.bat[0])
  })

  it('makes confetti from plain rectangles, thin ribbons included', () => {
    const shapes = artSources('carnaval').map(({ width, height }) => width / height)
    expect(Math.min(...shapes)).toBeLessThan(2)
    expect(Math.max(...shapes)).toBeGreaterThan(4)
  })
})
