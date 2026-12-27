const RGB = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/

/**
 * Whether what sits behind `start` is light: `data-snow-tone="light|dark"` on it or an ancestor if there is one (unless `honourTone` is
 * off), else the first painted background colour from it up to the root, else the system scheme.
 * shortcut: a background image or gradient is not sampled; put `data-snow-tone` on the band when its colour is not a plain background-color.
 */
export const isLightBehind = (start: Element | null, honourTone = true): boolean => {
  const tone = honourTone ? start?.closest('[data-snow-tone]')?.getAttribute('data-snow-tone') : null
  if (tone === 'light' || tone === 'dark') return tone === 'light'
  for (let el = start; el; el = el.parentElement) {
    const [, r, g, b, a] = RGB.exec(getComputedStyle(el).backgroundColor) ?? []
    if (r !== undefined && parseFloat(a ?? '1') > 0) return 0.2126 * +r + 0.7152 * +g! + 0.0722 * +b! > 140
  }
  return !window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** The page behind the flakes: what is behind the middle of the screen. `data-snow-tone` is for piles only, so a tall band marked with it does not flip the flakes. */
export const pageIsLight = (): boolean => isLightBehind(document.elementFromPoint?.(innerWidth / 2, innerHeight / 2) ?? document.body, false)

/** The fill of a pile: slate on a light background (about 4.5:1 on white), near-white on a dark one. */
export const pileFill = (light: boolean): string => (light ? '#64748b' : '#f4f7fb')
