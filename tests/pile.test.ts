import { describe, expect, it } from 'vitest'
import { CATCH, COLUMN, PILE_CAP, deposit, landingColumn, outline, smooth, surfaceOf } from '../src/pile'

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

describe('soft pile outline', () => {
  const glyphs = (length: number) => new Int16Array(length).fill(10)

  it('spreads one tall column into a mound with no lone peak', () => {
    const soft = smooth(Float32Array.of(0, 0, 4, 0, 0))
    expect(soft[2]).toBeLessThan(4)
    expect(soft[1]).toBeGreaterThan(0)
    expect(Math.max(...soft)).toBe(soft[2])
  })

  it('draws one run per stretch of snow, with continuous columns', () => {
    const runs = outline(glyphs(12), Float32Array.of(0, 0, 2, 3, 4, 3, 2, 0, 0, 0, 0, 0))
    expect(runs).toHaveLength(1)
    const { x, top, base } = runs[0]!
    expect(x.every((value, i) => i === 0 || value - x[i - 1]! === COLUMN)).toBe(true)
    expect(top.every((value, i) => value < base[i]!)).toBe(true)
  })

  it('drops films under a pixel and runs too narrow to be more than a speck', () => {
    expect(outline(glyphs(8), Float32Array.of(0, 0, 0.5, 0.5, 0.5, 0, 0, 0))).toEqual([])
    expect(outline(glyphs(8), Float32Array.of(0, 0, 0, 3, 0, 0, 0, 0))).toEqual([])
  })

  it('leaves out columns without a glyph under them', () => {
    const runs = outline(Int16Array.of(10, 10, 10, 10, 10, -1, -1, 10, 10, 10, 10, 10), new Float32Array(12).fill(4))
    expect(runs).toHaveLength(2)
    expect(runs.flatMap((run) => run.x).some((x) => x > 10 && x < 14)).toBe(false)
  })

  it('ends a run at a step taller than a line edge instead of bridging two lines', () => {
    // Two columns of one line, then four on the line 40 px below: a 40 px step is another line, a 6 px one a letter edge.
    const surface = Int16Array.of(10, 10, 10, 10, 10, 10, 50, 50, 50, 50, 50, 50)
    const heights = new Float32Array(12).fill(4)
    expect(outline(surface, heights, 20).map((run) => run.base[0])).toEqual([11, 51])
    expect(outline(surface, heights)).toHaveLength(1)
    const step = Int16Array.of(10, 10, 10, 10, 10, 10, 16, 16, 16, 16, 16, 16)
    expect(outline(step, heights, 20)).toHaveLength(1)
  })

  it('never lets the smoothed top rise above the snow a column can hold', () => {
    const step = Int16Array.of(10, 10, 10, 10, 10, 10, 30, 30, 30, 30, 30, 30)
    const heights = new Float32Array(12).fill(4)
    for (const { top, base } of outline(step, heights, 40)) top.forEach((y, i) => expect(base[i]! - y).toBeLessThanOrEqual(PILE_CAP + 1))
  })
})
