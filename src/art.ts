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
  heart: icon('heart'),
  flower: icon('flower'),
  // A cherry blossom petal, notched at the tip; a plain ellipse reads as a pill.
  petal: box(20, 20, (color) => `<path fill="${color}" d="M10 19C3 15 1 7 6 2L10 6L14 2C19 7 17 15 10 19Z"/>`),
  confetti: box(12, 8, (color) => `<rect width="12" height="8" rx="1" fill="${color}"/>`),
  // The leaves are plain shapes: Tabler's filled leaf has a cut-out vein that splits it into a crescent at this size.
  leaf: box(24, 24, (color) => `<path fill="${color}" d="M12 2C19 6 20 15 12 20C4 15 5 6 12 2ZM11.2 19h1.6v3.5h-1.6Z"/>`),
  // A maple leaf, drawn as a plain polygon: Tabler has no filled one.
  maple: box(24, 24, (color) => `<path fill="${color}" d="M12 2L14 6L17 5L16 9L20 8L18 11L21 13L15 14L14 18L13 22L11 22L10 18L9 14L3 13L6 11L4 8L8 9L7 5L10 6Z"/>`),
  dot: box(10, 10, (color) => `<circle cx="5" cy="5" r="4" fill="${color}"/>`),
  // A curled paper streamer.
  streamer: box(24, 24, (color) => `<path fill="${color}" d="M7 0C21 4 20 10 13 13C9 15 10 19 21 20L19 24C5 23 3 15 11 10C16 8 15 6 4 4Z"/>`)
}

const ART: Record<Exclude<Season, 'christmas'>, { shapes: (keyof typeof SHAPES)[]; palette: string[] }> = {
  halloween: { shapes: ['leaf', 'maple'], palette: ['#b7410e', '#d97706', '#c2410c', '#ea580c'] },
  valentine: { shapes: ['heart'], palette: ['#e11d48', '#f43f5e', '#f472b6'] },
  easter: { shapes: ['flower', 'petal'], palette: ['#f9a8d4', '#a5b4fc', '#86efac', '#fde68a', '#fdba74'] },
  carnaval: { shapes: ['confetti', 'dot', 'streamer'], palette: ['#16a34a', '#facc15', '#2563eb', '#ec4899'] }
}

/** The images a season's particles pick from, and what lies on a heading: every shape in every palette colour. */
export const artSources = (season: Exclude<Season, 'christmas'>): Source[] => {
  const { shapes, palette } = ART[season]
  return shapes.flatMap((shape) => palette.map(SHAPES[shape]))
}
