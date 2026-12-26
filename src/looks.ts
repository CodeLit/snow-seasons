import type { ISourceOptions } from '@tsparticles/engine'
import type { Season } from './season.js'

export interface Tokens {
  /** Flake colour. */
  snow: string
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
type Emoji = { emoji: string[]; phone: Variant; wide: Variant; speed: Range; opacity: Range }

export const WIDE_FROM = 768
/** The level at which the look is the reference one; 1 doubles the particle count, 0 is off. */
export const DEFAULT_INTENSITY = 0.5

// Radii in CSS px (tsParticles scales by the pixel ratio itself). Two groups read as depth: far flakes small, faint and slow,
// near ones larger and brighter.
const FAR = { count: { phone: 28, wide: 70 }, size: { min: 2, max: 4 }, opacity: { min: 0.3, max: 0.55 }, speed: 1.2 }
const NEAR = { count: { phone: 12, wide: 30 }, size: { min: 5, max: 9 }, opacity: { min: 0.6, max: 0.9 }, speed: 2.5 }
const SPIN_SPEED = 8
// tsParticles draws an emoji into a bitmap exactly one em box big, and colour emoji glyphs overflow it (up to a fifth of the box on a side). It pads by this share of the radius.
const EMOJI_PADDING = 0.2
// Never set `move.drift`: tsParticles integrates it as a constant acceleration, so flakes keep speeding up until the page reloads.

// One arm of a six-armed flake: a spoke with two forked tips, repeated three times, 60 degrees apart.
const SPOKE = 'M0-9V9M0-5.5l-2.4-2.4M0-5.5l2.4-2.4M0 5.5l-2.4 2.4M0 5.5l2.4 2.4'
const ARM_STEP_DEG = 60
const VIEWBOX = 20

// An emoji comes out about 1.85x its size (size 12-14 is 22-26 px, 15-17 is 28-32 px).
const emojiLook = (emoji: string[], speed: [number, number]): Emoji => ({
  emoji,
  phone: { count: 8, size: { min: 12, max: 14 } },
  wide: { count: 18, size: { min: 15, max: 17 } },
  speed: { min: speed[0], max: speed[1] },
  opacity: { min: 0.5, max: 0.7 }
})

export const EMOJI_LOOKS: Record<Exclude<Season, 'christmas'>, Emoji> = {
  halloween: emojiLook(['🦇', '🍂', '🍁'], [0.3, 0.8]),
  valentine: emojiLook(['💗', '💕', '🩷'], [0.4, 1]),
  easter: emojiLook(['🌸', '🌼', '🌷'], [0.4, 1]),
  carnaval: emojiLook(['🎭', '🎉', '🎊'], [0.4, 1.1])
}

/** The flake glyph with the colour baked in, as a data URI: no request, so a strict connect-src still allows it. */
export const flakeSrc = (color: string): string => {
  const arms = [0, 1, 2].map((a) => `<path transform="rotate(${a * ARM_STEP_DEG})" d="${SPOKE}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 20 20" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round">${arms}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const scale = (range: Range, factor: number): Range => ({ min: range.min * factor, max: range.max * factor })
const count = (n: number, factor: number) => Math.max(1, Math.round(n * factor))

/** Multiplier on the reference particle count: the `density` option times the intensity relative to its default. */
export const countScale = (density: number, intensity: number): number => (density * intensity) / DEFAULT_INTENSITY

/** How many particles a look holds: `near` flakes are a group of their own on top of the `far` ones. */
export const groupCounts = (season: Season, wide: boolean, factor: number): { far: number; near: number } => {
  const at = wide ? 'wide' : 'phone'
  if (season === 'christmas') return { far: count(FAR.count[at], factor), near: count(NEAR.count[at], factor) }
  return { far: count(EMOJI_LOOKS[season][at].count, factor), near: 0 }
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
  snow: string
  /** The canvas pixel ratio, which scales the emoji bitmap's padding like it scales the radius. */
  pixelRatio: number
  /** Hover state at build time, so the first frame already respects a held button. */
  hover: boolean
}

export const buildOptions = (input: BuildInput): ISourceOptions => {
  const { season, wide, density, size, speed, pixelRatio } = input
  const at = wide ? 'wide' : 'phone'
  const counts = groupCounts(season, wide, density)
  const hover = input.cursor ? { interactivity: interactivity((season === 'christmas' ? NEAR.size.max : EMOJI_LOOKS[season].wide.size.max) * size, input.hover) } : {}

  if (season === 'christmas') {
    const { far, near } = counts
    return {
      ...base,
      ...hover,
      particles: {
        // The total; the near group takes its share first, the rest are far flakes.
        number: { value: far + near, density: { enable: false } },
        shape: { type: 'image', options: { image: { src: flakeSrc(input.snow), width: VIEWBOX, height: VIEWBOX } } },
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

  const look = EMOJI_LOOKS[season]
  const variant = look[at]
  return {
    ...base,
    ...hover,
    particles: {
      number: { value: counts.far, density: { enable: false } },
      shape: { type: 'emoji', options: { emoji: { value: look.emoji, padding: Math.ceil(variant.size.max * size * pixelRatio * EMOJI_PADDING) } } },
      opacity: { value: look.opacity },
      size: { value: scale(variant.size, size) },
      move: {
        enable: true,
        direction: 'bottom',
        size: true,
        speed: scale(look.speed, speed),
        straight: false,
        outModes: { default: 'out' }
      }
    }
  }
}
