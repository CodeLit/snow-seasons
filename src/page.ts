const RGB = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/

type Rgb = [number, number, number]
export type Behind = { light: boolean; back: Rgb | null }

// Default snow of a light page, in order of preference, each with the WCAG contrast against the page it needs to show. White is the look on
// grey and blue mid-tones, pale sky blue on a white page; a deeper ice blue is for pages too light for either.
const SNOWS = [['#ffffff', 1.4], ['#b0def8', 1.3], ['#8fc3ea', 1.3]] as const
const BLUE_SNOW = SNOWS[1][0]

const channel = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const luminance = ([r, g, b]: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
const SNOW_LUMINANCE = SNOWS.map(([hex]) => luminance([1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb))

/** The default snow of a light page: the first of white, sky blue and deep ice that shows on `back` (no painted background means white), else the one that shows most. */
export const lightSnow = (back: Rgb | null): string => {
  const page = back ? luminance(back) : 1
  const seen = SNOW_LUMINANCE.map((snow) => contrast(snow, page))
  const first = SNOWS.findIndex(([, min], i) => seen[i]! >= min)
  return SNOWS[first >= 0 ? first : seen.indexOf(Math.max(...seen))]![0]
}

/**
 * What sits behind `start`: the first painted background colour from it up to the root (`back`), and whether it is light:
 * `data-snow-tone="light|dark"` on it or an ancestor if there is one (unless `honourTone` is off), else that colour, else the system scheme.
 * shortcut: a background image or gradient is not sampled; put `data-snow-tone` on the band when its colour is not a plain background-color.
 */
export const behind = (start: Element | null, honourTone = true): Behind => {
  const tone = honourTone ? start?.closest('[data-snow-tone]')?.getAttribute('data-snow-tone') : null
  let back: Rgb | null = null
  for (let el = start; el && !back; el = el.parentElement) {
    const [, r, g, b, a] = RGB.exec(getComputedStyle(el).backgroundColor) ?? []
    if (r !== undefined && parseFloat(a ?? '1') > 0) back = [+r, +g!, +b!]
  }
  if (tone === 'light' || tone === 'dark') return { light: tone === 'light', back }
  if (back) return { light: 0.2126 * back[0] + 0.7152 * back[1] + 0.0722 * back[2] > 140, back }
  return { light: !window.matchMedia('(prefers-color-scheme: dark)').matches, back }
}

export const isLightBehind = (start: Element | null, honourTone = true): boolean => behind(start, honourTone).light

// A control or a small element never sets the page tone: only what covers this much of the screen does (a saturated button must not turn a white page dark).
const PAGE_MIN_COVER = 0.5
const CONTROLS = 'button, a, input, select, textarea, label, [role="button"]'

/** The page behind the flakes: the topmost non-control element at the middle of the screen that covers most of it, else the body. `data-snow-tone` is for piles only, so a tall band marked with it does not flip the flakes. */
export const pageBehind = (): Behind => {
  const covers = (el: Element) => {
    const { width, height } = el.getBoundingClientRect()
    return !el.closest(CONTROLS) && width * height >= innerWidth * innerHeight * PAGE_MIN_COVER
  }
  return behind(document.elementsFromPoint?.(innerWidth / 2, innerHeight / 2).find(covers) ?? document.body, false)
}

// Sky-blue flakes lie as pale ice: a pile of the flake colour itself is a saturated slab on a white page.
const ICE = { body: '#cfe6f9', edge: '#a9d2ef' }

/** The body and the rim of a pile: pale ice under the default blue flakes, else the flake colour with `edgeOf` its rim. A colour the site chose is never swapped. */
export const pileOf = (flake: string, site = false): { body: string; edge: string } => (!site && flake === BLUE_SNOW ? ICE : { body: flake, edge: edgeOf(flake) })

/** The edge of a pile of this colour: the same hue a little deeper and cooler (white gives a pale grey-blue), never a dark stroke. */
export const edgeOf = (colour: string): string => `color-mix(in srgb, ${colour} 80%, #5b8fc7)`

/** The fill of the pile on `el` when the page's own snow colour does not fit what is behind it: the light page's default snow on a light background, near-white on a dark one. */
export const pileFill = (el: Element): string => {
  const { light, back } = behind(el)
  return light ? pileOf(lightSnow(back)).body : '#f4f7fb'
}
