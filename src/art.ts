import { ICONS } from './icons.js'
import type { Season } from './season.js'

export type Source = { src: string; width: number; height: number }

const GRID = 24
const uri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

// Icons are the filled Tabler outlines; the rest are plain geometry. Every shape is drawn once per palette colour.
const icon = (name: keyof typeof ICONS) => (color: string): Source => ({
  src: uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}">${ICONS[name].map((d) => `<path fill="${color}" d="${d}"/>`).join('')}</svg>`),
  width: GRID,
  height: GRID
})

const box = (width: number, height: number, inner: (color: string) => string) => (color: string): Source => ({
  src: uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${inner(color)}</svg>`),
  width,
  height
})

const SHAPES = {
  bat: icon('bat'),
  leaf: icon('leaf'),
  heart: icon('heart'),
  flower: icon('flower'),
  petal: box(12, 20, (color) => `<ellipse cx="6" cy="10" rx="5" ry="9.5" fill="${color}"/>`),
  confetti: box(12, 8, (color) => `<rect width="12" height="8" rx="1" fill="${color}"/>`),
  ribbon: box(24, 4, (color) => `<rect width="24" height="4" rx="1.5" fill="${color}"/>`)
}

const ART: Record<Exclude<Season, 'christmas'>, { shapes: (keyof typeof SHAPES)[]; palette: string[] }> = {
  halloween: { shapes: ['bat', 'leaf'], palette: ['#b7410e', '#d97706', '#c2410c', '#ea580c'] },
  valentine: { shapes: ['heart'], palette: ['#e11d48', '#f43f5e', '#f472b6'] },
  easter: { shapes: ['flower', 'petal'], palette: ['#f9a8d4', '#a5b4fc', '#86efac', '#fde68a', '#fdba74'] },
  carnaval: { shapes: ['confetti', 'ribbon'], palette: ['#16a34a', '#facc15', '#2563eb', '#ec4899'] }
}

/** The images a season's particles pick from: every shape in every palette colour. */
export const artSources = (season: Exclude<Season, 'christmas'>): Source[] => {
  const { shapes, palette } = ART[season]
  return shapes.flatMap((shape) => palette.map(SHAPES[shape]))
}
