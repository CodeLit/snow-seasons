// The maths of snow piling up on letters. No imports, so it runs anywhere. The idea (a hidden collision mask of the text, where a flake that
// reaches a glyph pixel stays) is after "Catchy snow text and elements" by codump, CC BY 4.0:
// https://codump.github.io/code/catchy-snow-text-and-elements. The code is written from scratch.

/** Width of one pile column, in CSS px. */
export const COLUMN = 2
/** The tallest a pile gets, in CSS px: the letters under it stay readable. */
export const PILE_CAP = 4
/** The deepest snow a roof holds. */
export const ROOF_CAP = 10
/** What `pileMax` accepts: a height in CSS px for a heading's pile, or `'infinite'`. */
export type PileMax = number | 'infinite'

/**
 * The cap of one pile in CSS px. `base` is its default (a heading's or a roof's); a number asks for that many px on a heading and the same extra on a roof.
 * `'infinite'` lets the snow rise as high as the element is tall. Either way it stops where the viewport ends (`room`: the viewport height, or less above the page top),
 * and never drops below `base`. A missing or unusable value gives `base`.
 */
export const capFor = (want: PileMax | undefined, base: number, boxHeight: number, room: number): number => {
  const target = want === 'infinite' ? boxHeight : typeof want === 'number' && want > 0 ? base + want - PILE_CAP : base
  return Math.max(base, Math.min(target, room))
}

/** How far above its surface a flake still counts as landing on it, in CSS px. */
export const CATCH = 6

const OPAQUE = 128

/**
 * The collision mask of a text: for every column, the row of the first glyph pixel from the top, or -1 where the
 * column holds none. `rgba` is the mask canvas's `getImageData().data`.
 */
export const surfaceOf = (rgba: Uint8ClampedArray, width: number, height: number): Int16Array => {
  const columns = Math.ceil(width / COLUMN)
  const surface = new Int16Array(columns).fill(-1)
  for (let column = 0; column < columns; column++) {
    const to = Math.min(width, (column + 1) * COLUMN)
    scan: for (let y = 0; y < height; y++) {
      for (let x = column * COLUMN; x < to; x++) {
        if (rgba[(y * width + x) * 4 + 3]! >= OPAQUE) {
          surface[column] = y
          break scan
        }
      }
    }
  }
  return surface
}

/**
 * The column a flake at `x`, `y` (relative to the mask) lands on, or -1: it has to be just above the pile's top
 * there, so a flake that is already inside a letter falls through it.
 */
export const landingColumn = (surface: Int16Array, heights: Float32Array, x: number, y: number): number => {
  const column = Math.floor(x / COLUMN)
  const surfaceY = surface[column]
  if (surfaceY === undefined || surfaceY < 0) return -1
  const top = surfaceY - heights[column]!
  return y >= top && y < top + CATCH ? column : -1
}

/** The steepest fall of the glyph tops from one column to the next (CSS px) that snow still rests on: about 63 degrees. */
const REPOSE = 2 * COLUMN

/** Whether a column lies at the foot of a wall: a neighbouring column stands higher than snow can climb. Snow slides off it, so it holds none. */
export const onWall = (surface: Int16Array, column: number): boolean => {
  const here = surface[column]!
  return here >= 0 && [column - 1, column + 1].some((next) => surface[next]! >= 0 && here - surface[next]! > REPOSE)
}

/** How many px snow may stand on a column: no steeper than 45 degrees, so as many px as the column is columns from the edge of the ledge it rests on. */
const ledgeCap = (surface: Int16Array, column: number, cap: number): number => {
  const held = (c: number) => surface[c]! >= 0 && !onWall(surface, c)
  let reach = 1
  while (reach * COLUMN < cap && held(column - reach) && held(column + reach)) reach++
  return Math.min(cap, reach * COLUMN)
}

/**
 * Settles a flake of this radius on a column and its neighbours, up to `cap` (the heading cap by default). `rate` scales how much a flake adds.
 * With `surface`, a column at the foot of a wall gets none, and snow rises no steeper than it can stand: a narrow ledge holds a low mound, not a tower.
 * Returns whether any column grew.
 */
export const deposit = (heights: Float32Array, column: number, radius: number, rate = 1, cap = PILE_CAP, surface?: Int16Array): boolean => {
  let grew = false
  const reach = Math.max(1, Math.round(radius / COLUMN))
  for (let c = Math.max(0, column - reach); c <= Math.min(heights.length - 1, column + reach); c++) {
    if (surface && onWall(surface, c)) continue
    const share = 1 - Math.abs(c - column) / (reach + 1)
    const next = Math.max(heights[c]!, Math.min(surface ? ledgeCap(surface, c, cap) : cap, heights[c]! + radius * 0.8 * share * rate))
    if (next > heights[c]!) grew = true
    heights[c] = next
  }
  return grew
}

/** Columns lower than this are not drawn: a film under a pixel reads as a speck. */
const MIN_HEIGHT = 1.25
/** A run narrower than this many columns is dropped: a lone bump is a speck too. */
const MIN_RUN = 4
/** A run whose snow never gets this thick (CSS px) is a film, not a drift, and is dropped. */
const MIN_PEAK = 2
/** How far the pile reaches into the glyph below it, so it sits on the letter instead of hovering. */
const SINK = 1

/** One stretch of snow along a word: for each column its centre, the top of the snow and the glyph top it rests on, in CSS px. */
export type Run = { x: number[]; top: number[]; base: number[] }

/** [1 2 1] / 4 blur, `passes` times, edges held, so one tall column spreads into a mound. */
export const smooth = (heights: Float32Array, passes = 3): Float32Array => {
  let from = heights
  for (let pass = 0; pass < passes; pass++) {
    const to = new Float32Array(from.length)
    for (let i = 0; i < from.length; i++) to[i] = (from[i - 1] ?? from[i]!) * 0.25 + from[i]! * 0.5 + (from[i + 1] ?? from[i]!) * 0.25
    from = to
  }
  return from
}

/** Blurs the top of the snow along the run so it bridges the small steps between letters instead of copying them; it never sinks below the glyph. */
const level = (run: Run): Run => {
  const top = smooth(Float32Array.from(run.top), 2)
  return { ...run, top: run.top.map((_, i) => Math.min(top[i]!, run.base[i]! - MIN_HEIGHT)) }
}

const thick = (run: Run) => run.x.length >= MIN_RUN && run.top.some((top, i) => run.base[i]! - SINK - top >= MIN_PEAK)

/**
 * The smoothed pile as continuous runs, each ready to be drawn as one curve. A column at the foot of a wall (`onWall`) holds no snow, so a
 * run ends there instead of bridging a step to another letter or line of text.
 */
export const outline = (surface: Int16Array, heights: Float32Array): Run[] => {
  const soft = smooth(heights)
  const runs: Run[] = []
  let run: Run | undefined
  for (let column = 0; column <= soft.length; column++) {
    const rest = surface[column]
    const covered = column < soft.length && rest !== undefined && rest >= 0 && soft[column]! >= MIN_HEIGHT && !onWall(surface, column)
    if (covered) {
      run ??= { x: [], top: [], base: [] }
      run.x.push((column + 0.5) * COLUMN)
      run.top.push(rest! - soft[column]!)
      run.base.push(rest! + SINK)
    } else if (run) {
      if (thick(run)) runs.push(level(run))
      run = undefined
    }
  }
  return runs
}

/**
 * The column whose drawn snow is under a point (x across the pile, y in the surface's own rows), with `slack` px above it and a
 * column either side; -1 for none. Never a point on the glyphs under the snow: a press there is a text selection, not a scoop. It reads the outline, because the snow is drawn levelled between letters and so stands higher than
 * its own column's height says. A melting column (`rate`) is not snow to take.
 */
export const snowColumnAt = (surface: Int16Array, heights: Float32Array, rate: Float32Array, x: number, y: number, slack: number): number => {
  for (const run of outline(surface, heights)) {
    for (let i = 0; i < run.x.length; i++) {
      const column = Math.floor(run.x[i]! / COLUMN)
      if (Math.abs(run.x[i]! - x) <= COLUMN / 2 && rate[column] === 0 && y >= run.top[i]! - slack && y <= run.base[i]!) return column
    }
  }
  return -1
}
