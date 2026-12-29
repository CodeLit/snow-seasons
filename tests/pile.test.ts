import { describe, expect, it } from 'vitest'
import { CATCH, COLUMN, PILE_CAP, ROOF_CAP, capFor, deposit, landingColumn, outline, smooth, snowColumnAt, surfaceOf } from '../src/pile'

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
    // A long run that never gets thicker than a film is a speck as well.
    expect(outline(glyphs(12), new Float32Array(12).fill(1.4))).toEqual([])
    expect(outline(glyphs(12), new Float32Array(12).fill(2.5))).toHaveLength(1)
  })

  it('leaves out columns without a glyph under them', () => {
    const runs = outline(Int16Array.of(10, 10, 10, 10, 10, -1, -1, 10, 10, 10, 10, 10), new Float32Array(12).fill(4))
    expect(runs).toHaveLength(2)
    expect(runs.flatMap((run) => run.x).some((x) => x > 10 && x < 14)).toBe(false)
  })

  it('ends a run at a wall instead of bridging two lines, and bridges the step of a letter edge', () => {
    // Six columns of one line, then six on the line 40 px below: a wall. A 4 px step is a letter edge.
    const surface = Int16Array.of(10, 10, 10, 10, 10, 10, 50, 50, 50, 50, 50, 50)
    const heights = new Float32Array(12).fill(4)
    expect(outline(surface, heights).map((run) => run.base[0])).toEqual([11, 51])
    const step = Int16Array.of(10, 10, 10, 10, 10, 10, 14, 14, 14, 14, 14, 14)
    expect(outline(step, heights)).toHaveLength(1)
  })
})

describe('snowColumnAt', () => {
  // Tall letters, then low ones a letter edge lower: the snow is drawn levelled across the step, so beside it the snow stands above its column's own height.
  const surface = Int16Array.from({ length: 20 }, (_, c) => (c < 10 ? 2 : 6))
  const heights = new Float32Array(20).fill(4)
  const rate = new Float32Array(20)
  const at = (x: number, y: number, r = rate) => snowColumnAt(surface, heights, r, x, y, 6)

  it('finds the snow where it is drawn, also above its own column', () => {
    const [run] = outline(surface, heights)
    const i = run!.x.findIndex((x) => x > 10 * COLUMN)
    expect(run!.top[i]).toBeLessThan(6 - 4 - 1)
    expect(at(run!.x[i]!, run!.top[i]! + 1)).toBe(Math.floor(run!.x[i]! / COLUMN))
  })

  it('stops at the glyphs: a point just under the snow is on a letter, not on snow', () => {
    const [run] = outline(surface, heights)
    expect(at(run!.x[2]!, run!.base[2]!)).toBeGreaterThanOrEqual(0)
    expect(at(run!.x[2]!, run!.base[2]! + 1)).toBe(-1)
  })

  it('finds nothing in the air above the snow, off the pile, or in a melting column', () => {
    const [run] = outline(surface, heights)
    expect(at(15 * COLUMN, -20)).toBe(-1)
    expect(at(40 * COLUMN, 40)).toBe(-1)
    const melting = new Float32Array(20).fill(1)
    expect(at(run!.x[15]!, run!.top[15]! + 1, melting)).toBe(-1)
  })
})

describe('a wall holds no snow', () => {
  // A stem 8 columns wide whose top is 56 px above the top of a foot 8 columns wide: the step is a wall, not a slope.
  const STEM_TOP = 20
  const FOOT_TOP = 76
  const WALL_FOOT = 8
  const surface = Int16Array.from([...Array(WALL_FOOT).fill(STEM_TOP), ...Array(WALL_FOOT).fill(FOOT_TOP)])
  const columnsOf = (runs: ReturnType<typeof outline>) => runs.flatMap((run) => run.x.map((x) => Math.floor(x / COLUMN)))

  it.each([PILE_CAP, 40])('draws no sliver down the step however full the pile is (%d px)', (full) => {
    const runs = outline(surface, new Float32Array(surface.length).fill(full))

    expect(columnsOf(runs)).not.toContain(WALL_FOOT)
    expect(columnsOf(runs)).toContain(WALL_FOOT + 1)
    for (const run of runs) run.x.forEach((_, i) => expect(run.base[i]! - run.top[i]!).toBeLessThanOrEqual(full + 2))
  })

  it('draws a slope that snow rests on, and none of a steep side', () => {
    const slope = Int16Array.from([10, 12, 14, 16, 18, 20, 22, 24])
    const cliff = Int16Array.from([10, 12, 14, 30, 50, 70, 90, 110])

    expect(columnsOf(outline(slope, new Float32Array(8).fill(PILE_CAP)))).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(columnsOf(outline(cliff, new Float32Array(8).fill(PILE_CAP)))).not.toContain(4)
  })

  it('gives the foot of a wall no deposit, and a flake beside it settles on the columns that can hold it', () => {
    const heights = new Float32Array(surface.length)

    deposit(heights, WALL_FOOT, 6, 1, PILE_CAP, surface)

    expect(heights[WALL_FOOT]).toBe(0)
    expect(heights[WALL_FOOT + 1]).toBeGreaterThan(0)
  })

  it('does not take the snow of a lower letter for a press on the taller one beside it', () => {
    const heights = new Float32Array(surface.length).fill(PILE_CAP)
    const lower = outline(surface, heights).find((run) => run.base[0] === FOOT_TOP + 1)!
    const edge = (WALL_FOOT - 1) * COLUMN + COLUMN / 2

    expect(snowColumnAt(surface, heights, new Float32Array(surface.length), edge, FOOT_TOP - 2, 6)).toBe(-1)
    expect(snowColumnAt(surface, heights, new Float32Array(surface.length), lower.x[1]!, FOOT_TOP - 2, 6)).toBeGreaterThanOrEqual(0)
  })
})

describe('snow stands no steeper than a ledge holds it', () => {
  const HIGH_CAP = 100
  const fill = (surface: Int16Array) => {
    const heights = new Float32Array(surface.length)
    for (let i = 0; i < 2000; i++) deposit(heights, Math.floor(surface.length / 2), 6, 1, HIGH_CAP, surface)
    return Math.max(...heights)
  }

  it('piles a mound as high as half the ledge is wide, not a tower to the cap', () => {
    const stem = Int16Array.from([-1, -1, ...Array(6).fill(20), -1, -1])
    const roof = Int16Array.from({ length: 2 * HIGH_CAP + 2 }, () => 20)

    expect(fill(stem)).toBeLessThanOrEqual(3 * COLUMN)
    expect(fill(roof)).toBe(HIGH_CAP)
  })

  it('keeps snow that is already higher, as one restored from storage may be', () => {
    const surface = Int16Array.from([-1, ...Array(4).fill(20), -1])
    const heights = new Float32Array([0, 30, 30, 30, 30, 0])

    deposit(heights, 3, 6, 1, HIGH_CAP, surface)

    expect(Math.min(...heights.slice(1, 5))).toBeGreaterThanOrEqual(30)
  })
})

describe('capFor', () => {
  const ROOM = 800
  const BOX = 60

  it('is the default for a missing or unusable value, on a heading and on a roof', () => {
    for (const bad of [undefined, 0, -3, NaN]) expect(capFor(bad, PILE_CAP, BOX, ROOM)).toBe(PILE_CAP)
    expect(capFor(undefined, ROOF_CAP, BOX, ROOM)).toBe(ROOF_CAP)
  })

  it('takes a number as the heading cap and gives a roof the same extra', () => {
    expect(capFor(30, PILE_CAP, BOX, ROOM)).toBe(30)
    expect(capFor(30, ROOF_CAP, BOX, ROOM)).toBe(ROOF_CAP + 30 - PILE_CAP)
  })

  it('lets an infinite pile rise as high as its element is tall', () => {
    expect(capFor('infinite', PILE_CAP, BOX, ROOM)).toBe(BOX)
    expect(capFor('infinite', ROOF_CAP, 220, ROOM)).toBe(220)
  })

  it('stops at the viewport whatever is asked, and never goes under the default', () => {
    expect(capFor(5000, PILE_CAP, BOX, ROOM)).toBe(ROOM)
    expect(capFor('infinite', ROOF_CAP, 2000, ROOM)).toBe(ROOM)
    expect(capFor('infinite', PILE_CAP, BOX, 2)).toBe(PILE_CAP)
    expect(capFor('infinite', PILE_CAP, 1, ROOM)).toBe(PILE_CAP)
  })

  it('lets deposit grow a pile to the larger cap and no further', () => {
    const heights = new Float32Array(9)
    const cap = capFor('infinite', PILE_CAP, BOX, ROOM)
    for (let i = 0; i < 5000; i++) deposit(heights, 4, 6, 1, cap)
    expect(Math.max(...heights)).toBe(BOX)
    expect(deposit(heights, 4, 6, 1, cap)).toBe(false)
  })
})
