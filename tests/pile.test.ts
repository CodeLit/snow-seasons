import { describe, expect, it } from 'vitest'
import { CATCH, COLUMN, PILE_CAP, deposit, landingColumn, surfaceOf } from '../src/pile'

// A 6x8 mask: a glyph pixel at column 0 from row 3, at column 1 from row 5, nothing in column 2.
const mask = () => {
  const width = 3 * COLUMN
  const height = 8
  const rgba = new Uint8ClampedArray(width * height * 4)
  const ink = (x: number, y: number) => (rgba[(y * width + x) * 4 + 3] = 255)
  for (let y = 3; y < height; y++) ink(0, y)
  for (let y = 5; y < height; y++) ink(COLUMN + 1, y)
  return surfaceOf(rgba, width, height)
}

describe('snow pile maths', () => {
  it('finds the top of the glyphs in every column, -1 where there are none', () => {
    expect([...mask()]).toEqual([3, 5, -1])
  })

  it('lands a flake just above the pile, not in empty air, a gap or a letter', () => {
    const surface = mask()
    const heights = new Float32Array(3)
    expect(landingColumn(surface, heights, 1, 3)).toBe(0)
    expect(landingColumn(surface, heights, 1, 3 - CATCH - 1)).toBe(-1)
    expect(landingColumn(surface, heights, 1, 3 + CATCH)).toBe(-1)
    expect(landingColumn(surface, heights, 2 * COLUMN + 1, 3)).toBe(-1)
    expect(landingColumn(surface, heights, 99, 3)).toBe(-1)
  })

  it('raises the landing line as the pile grows', () => {
    const surface = mask()
    const heights = new Float32Array([2, 0, 0])
    expect(landingColumn(surface, heights, 1, 1)).toBe(0)
    expect(landingColumn(surface, heights, 1, 1 - CATCH)).toBe(-1)
  })

  it('never grows past the cap, and says when it stops growing', () => {
    const heights = new Float32Array(5)
    expect(deposit(heights, 2, 6)).toBe(true)
    for (let i = 0; i < 500; i++) deposit(heights, 2, 6)
    expect(Math.max(...heights)).toBe(PILE_CAP)
    expect(deposit(heights, 2, 6)).toBe(false)
  })

  it('grows in proportion to the rate, and still stops at the cap', () => {
    const slow = new Float32Array(5)
    const fast = new Float32Array(5)
    deposit(slow, 2, 2, 0.5)
    deposit(fast, 2, 2, 2)
    expect(fast[2]).toBeCloseTo(slow[2]! * 4)
    for (let i = 0; i < 500; i++) deposit(fast, 2, 6, 2)
    expect(Math.max(...fast)).toBe(PILE_CAP)
  })

  it('is highest where the flake landed, tapers off, and stays inside the array at the edges', () => {
    const heights = new Float32Array(9)
    deposit(heights, 4, 4)
    expect(heights[4]).toBeGreaterThan(heights[3]!)
    expect(heights[3]).toBeGreaterThan(heights[2]!)
    expect(() => deposit(heights, 0, 9)).not.toThrow()
    expect(() => deposit(heights, 8, 9)).not.toThrow()
  })
})
