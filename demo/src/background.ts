export type Tone = 'light' | 'dark'

export const DEFAULT_BG: Record<Tone, string> = { light: '#a9c8e8', dark: '#0f172a' }

export const SWATCHES = [
  { key: 'bgBlue', colors: ['#d4e6f9', '#bcd4ee', '#a9c8e8', '#8fb4dc', '#7aa6d6'] },
  { key: 'bgGray', colors: ['#f1f5f9', '#e2e8f0', '#dbe2ec', '#cbd5e1', '#94a3b8'] },
  { key: 'bgWhite', colors: ['#ffffff'] },
  { key: 'bgDark', colors: ['#0f172a', '#172554', '#1f2937', '#000000'] }
] as const

// #rgb or #rrggbb: the build's CSS minifier shortens the theme's colours.
const luminance = (hex: string) => {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex
  return [1, 3, 5].reduce((sum, at, i) => {
    const v = parseInt(full.slice(at, at + 2), 16) / 255
    return sum + (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!
  }, 0)
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** The theme whose text reads on `color`. */
export const toneOf = (color: string): Tone => (contrast(color, '#000000') >= contrast(color, '#ffffff') ? 'light' : 'dark')

const INK: Record<Tone, [string, string]> = { light: ['#0f172a', '#000000'], dark: ['#f8fafc', '#ffffff'] }
const SNOW_VARS = ['--season-snow', '--season-snow-rim', '--season-snow-edge']
// What sits straight on the page background, and the theme colour it uses when that one reads there.
const TEXT_VARS = [['--text', '--text'], ['--muted', '--muted'], ['--page-accent', '--accent']] as const

/** Puts the theme and the page colour on <html>. The package watches those attributes and picks its snow again. */
export const paintPage = (theme: Tone, color: string) => {
  const root = document.documentElement
  root.dataset.theme = theme
  root.style.setProperty('--page', color)
  for (const name of [...SNOW_VARS, ...TEXT_VARS.map(([name]) => name)]) root.style.removeProperty(name)
  // The default page is the stylesheet's own look. A picked one drops the snow tokens, so the package chooses from the background.
  if (color === DEFAULT_BG[theme]) return
  for (const name of SNOW_VARS) root.style.setProperty(name, 'initial')
  const themed = getComputedStyle(root)
  const failing = TEXT_VARS.filter(([, from]) => contrast(color, themed.getPropertyValue(from).trim()) < 4.5)
  const ink = INK[theme].find((c) => contrast(color, c) >= 4.5) ?? INK[theme][1]
  for (const [name] of failing) root.style.setProperty(name, ink)
}
