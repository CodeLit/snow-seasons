import type { ISourceOptions } from '@tsparticles/engine'
import type { Season } from './season.js'

export interface Tokens {
  /** Flake colour; a list (or a comma-separated CSS value) gives each flake one of them at random. */
  snow: string | string[]
  /** Optional thin edge round each flake, in the same order as `snow`, so flakes read on a page of their own colour. */
  snowRim?: string | string[]
  /** Edge of the heading piles: the drop shadow that lifts white snow off a light page. Transparent on dark. */
  snowEdge: string
  /** Halloween glow along the bottom edge. */
  glow: string
}

export interface Tuning {
  /** Multiplies the number of particles. */
  density: number
  /** Multiplies the particle size. */
  size: number
  /** Multiplies the fall speed. */
  speed: number
  /** Flakes glide round the cursor and lean with it. */
  cursor: boolean
}

type Range = { min: number; max: number }
type Variant = { count: number; size: Range }
// The shapes and colours of a season's pieces are in art.ts, a lazy chunk. `spin` is the rotation speed, `roll` makes a piece tumble end over end.
type Art = { phone: Variant; wide: Variant; speed: Range; opacity: Range; spin: number; roll: boolean }

export const WIDE_FROM = 768
/** The level at which the look is the reference one; 1 doubles the particle count, 0 is off. */
export const DEFAULT_INTENSITY = 0.5
/** Above the page's own layers, below a typical modal; the layer ignores the pointer, so nothing under it is blocked. */
export const DEFAULT_Z_INDEX = 40

// Fall speeds are calibrated in on-screen px/s at 1728 px wide (mean vertical, steady state): 60 at the default level, 209 at full.
const BASE_PACE = 1.34
const FULL_PACE = 3.5

/** What the level asks of the fall speed: the calm reference up to the default level, then rising to `FULL_PACE` times it at 1. */
export const paceScale = (intensity: number): number =>
  BASE_PACE * (1 + ((FULL_PACE - 1) * Math.max(0, intensity - DEFAULT_INTENSITY)) / (1 - DEFAULT_INTENSITY))

// Radii in CSS px (tsParticles scales by the pixel ratio itself). Two groups read as depth: far flakes small, faint and slow,
// near ones larger and brighter.
const FAR = { count: { phone: 28, wide: 70 }, size: { min: 2, max: 4 }, opacity: { min: 0.3, max: 0.55 }, speed: 1.2 }
const NEAR = { count: { phone: 12, wide: 30 }, size: { min: 5, max: 9 }, opacity: { min: 0.6, max: 0.9 }, speed: 2.5 }
// About a turn per ten seconds.
const SPIN_SPEED = 7
// Never set `move.drift`: tsParticles integrates it as a constant acceleration, so flakes keep speeding up until the page reloads.

// Radii in CSS px: an icon is drawn twice its radius wide, confetti is smaller and more numerous.
const art = (look: Omit<Art, 'opacity'> & { opacity?: Range }): Art => ({ opacity: { min: 0.6, max: 0.85 }, ...look })

export const ART_LOOKS: Record<Exclude<Season, 'christmas'>, Art> = {
  halloween: art({ phone: { count: 8, size: { min: 9, max: 12 } }, wide: { count: 18, size: { min: 11, max: 15 } }, speed: { min: 0.3, max: 0.8 }, spin: 6, roll: true }),
  valentine: art({ phone: { count: 8, size: { min: 8, max: 11 } }, wide: { count: 18, size: { min: 10, max: 14 } }, speed: { min: 0.4, max: 1 }, spin: 2, roll: false }),
  easter: art({ phone: { count: 8, size: { min: 8, max: 11 } }, wide: { count: 18, size: { min: 10, max: 14 } }, speed: { min: 0.4, max: 1 }, spin: 6, roll: true }),
  carnaval: art({ phone: { count: 16, size: { min: 3, max: 6 } }, wide: { count: 36, size: { min: 4, max: 8 } }, speed: { min: 0.6, max: 1.4 }, spin: 12, roll: true, opacity: { min: 0.7, max: 0.95 } })
}

const scale = (range: Range, factor: number): Range => ({ min: range.min * factor, max: range.max * factor })
const count = (n: number, factor: number) => Math.max(1, Math.round(n * factor))

/** Multiplier on the reference particle count: the `density` option times the intensity relative to its default. */
export const countScale = (density: number, intensity: number): number => (density * intensity) / DEFAULT_INTENSITY

/** How many particles a look holds: `near` flakes are a group of their own on top of the `far` ones. */
export const groupCounts = (season: Season, wide: boolean, factor: number): { far: number; near: number } => {
  const at = wide ? 'wide' : 'phone'
  if (season === 'christmas') return { far: count(FAR.count[at], factor), near: count(NEAR.count[at], factor) }
  return { far: count(ART_LOOKS[season][at].count, factor), near: 0 }
}

const interactivity = (maxSize: number, on: boolean): ISourceOptions['interactivity'] => ({
  // `window` detection works while the layer itself stays click-through.
  detectsOn: 'window',
  events: { onHover: { enable: on, mode: ['repulse', 'parallax'] } },
  modes: {
    repulse: { distance: 110, speed: 1, factor: 6, maxSpeed: 6, easing: 'ease-out-quad' },
    // Parallax leans the field by a multiple of the biggest flake.
    parallax: { force: maxSize * 15, smooth: 40 }
  }
})

const base = {
  fullScreen: { enable: false },
  background: { color: 'transparent' },
  detectRetina: true,
  fpsLimit: 60,
  pauseOnBlur: false
} satisfies ISourceOptions

export interface BuildInput extends Omit<Tuning, 'density'> {
  /** Particle-count multiplier, see `countScale`. */
  density: number
  season: Season
  wide: boolean
  /** The season's images (glyphs.ts for Christmas, art.ts for the rest, both loaded on demand); each particle picks one at random. */
  images: { src: string; width: number; height: number }[]
  /** Hover state at build time, so the first frame already respects a held button. */
  hover: boolean
}

export const buildOptions = (input: BuildInput): ISourceOptions => {
  const { season, wide, density, size, speed } = input
  const at = wide ? 'wide' : 'phone'
  const counts = groupCounts(season, wide, density)
  const hover = input.cursor ? { interactivity: interactivity((season === 'christmas' ? NEAR.size.max : ART_LOOKS[season].wide.size.max) * size, input.hover) } : {}

  if (season === 'christmas') {
    const { far, near } = counts
    return {
      ...base,
      ...hover,
      particles: {
        // The total; the near group takes its share first, the rest are far flakes.
        number: { value: far + near, density: { enable: false } },
        shape: { type: 'image', options: { image: input.images } },
        rotate: { value: { min: 0, max: 360 }, direction: 'random', animation: { enable: true, speed: SPIN_SPEED } },
        opacity: { value: FAR.opacity },
        size: { value: scale(FAR.size, size) },
        move: {
          enable: true,
          direction: 'bottom',
          speed: FAR.speed * speed,
          straight: false,
          outModes: { default: 'out' }
        },
        groups: {
          near: {
            number: { value: near },
            opacity: { value: NEAR.opacity },
            size: { value: scale(NEAR.size, size) },
            move: { speed: NEAR.speed * speed }
          }
        }
      }
    }
  }

  const look = ART_LOOKS[season]
  return {
    ...base,
    ...hover,
    particles: {
      number: { value: counts.far, density: { enable: false } },
      shape: { type: 'image', options: { image: input.images } },
      rotate: { value: { min: 0, max: 360 }, direction: 'random', animation: { enable: true, speed: look.spin } },
      ...(look.roll && { roll: { enable: true, mode: 'horizontal', speed: { min: 12, max: 22 }, darken: { enable: false, value: 0 }, enlighten: { enable: false, value: 0 } } }),
      opacity: { value: look.opacity },
      size: { value: scale(look[at].size, size) },
      move: {
        enable: true,
        direction: 'bottom',
        speed: scale(look.speed, speed),
        straight: false,
        outModes: { default: 'out' }
      }
    }
  }
}
