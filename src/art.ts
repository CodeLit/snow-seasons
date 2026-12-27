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
  heart: icon('heart'),
  flower: icon('flower'),
  petal: box(12, 20, (color) => `<ellipse cx="6" cy="10" rx="5" ry="9.5" fill="${color}"/>`),
  confetti: box(12, 8, (color) => `<rect width="12" height="8" rx="1" fill="${color}"/>`),
  // The leaves are plain shapes: Tabler's filled leaf has a cut-out vein that splits it into a crescent at this size.
  leaf: box(24, 24, (color) => `<path fill="${color}" d="M12 2C19 6 20 15 12 20C4 15 5 6 12 2ZM11.2 19h1.6v3.5h-1.6Z"/>`),
  // A maple leaf, drawn as a plain polygon: Tabler has no filled one.
  maple: box(24, 24, (color) => `<path fill="${color}" d="M12 2L14 6L17 5L16 9L20 8L18 11L21 13L15 14L14 18L13 22L11 22L10 18L9 14L3 13L6 11L4 8L8 9L7 5L10 6Z"/>`),
  ribbon: box(24, 4, (color) => `<rect width="24" height="4" rx="1.5" fill="${color}"/>`)
}

const ART: Record<Exclude<Season, 'christmas'>, { shapes: (keyof typeof SHAPES)[]; palette: string[] }> = {
  halloween: { shapes: ['bat', 'leaf', 'maple'], palette: ['#b7410e', '#d97706', '#c2410c', '#ea580c'] },
  valentine: { shapes: ['heart'], palette: ['#e11d48', '#f43f5e', '#f472b6'] },
  easter: { shapes: ['flower', 'petal'], palette: ['#f9a8d4', '#a5b4fc', '#86efac', '#fde68a', '#fdba74'] },
  carnaval: { shapes: ['confetti', 'ribbon'], palette: ['#16a34a', '#facc15', '#2563eb', '#ec4899'] }
}

/** The images a season's particles pick from: every shape in every palette colour. */
export const artSources = (season: Exclude<Season, 'christmas'>): Source[] => {
  const { shapes, palette } = ART[season]
  return shapes.flatMap((shape) => palette.map(SHAPES[shape]))
}

/** The pieces that lie on a heading: the same art without the bats, which do not rest. */
export const restSources = (season: Exclude<Season, 'christmas'>): Source[] => {
  const { shapes, palette } = ART[season]
  return shapes.filter((shape) => shape !== 'bat').flatMap((shape) => palette.map(SHAPES[shape]))
}
