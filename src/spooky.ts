import type { Engine as Tsp, IShapeDrawData, Particle } from '@tsparticles/engine'

/** One wing beat. */
const BEAT_MS = 420
const STEM = '#4d7c0f'
const TURN = Math.PI * 2

/** Where the wing tips are, from -1 (down stroke) to 1 (up); each bat beats out of step with the others. */
export const wingLift = (now: number, id: number): number => Math.sin((now / BEAT_MS) * TURN + id)

type Colours = { color: string; face: string }
const colours = (particle: Particle) => particle.shapeData as unknown as Colours

type Ctx = IShapeDrawData['context']
const fill = (c: Ctx, path: () => void) => {
  c.beginPath()
  path()
  c.fill()
}

// Drawn head-on: only the wing tips move, so the bat keeps its full span and never turns edge-on.
const bat = ({ context: c, particle, radius: r, opacity }: IShapeDrawData) => {
  const tip = r * (-0.1 - 0.45 * wingLift(performance.now(), particle.id))
  c.globalAlpha = opacity
  c.fillStyle = colours(particle).color
  for (const s of [-r, r]) {
    fill(c, () => {
      c.moveTo(0, -0.12 * r)
      c.quadraticCurveTo(0.45 * s, -0.55 * r + tip * 0.6, s, tip)
      c.quadraticCurveTo(0.72 * s, tip * 0.6 + 0.08 * r, 0.68 * s, tip * 0.5 + 0.38 * r)
      c.quadraticCurveTo(0.52 * s, tip * 0.3 + 0.08 * r, 0.38 * s, tip * 0.2 + 0.38 * r)
      c.quadraticCurveTo(0.22 * s, 0.14 * r, 0, 0.36 * r)
    })
    // An ear.
    fill(c, () => {
      c.moveTo(0.02 * s, -0.3 * r)
      c.lineTo(0.13 * s, -0.5 * r)
      c.lineTo(0.15 * s, -0.22 * r)
    })
  }
  fill(c, () => c.ellipse(0, 0.06 * r, 0.15 * r, 0.32 * r, 0, 0, TURN))
  fill(c, () => c.arc(0, -0.24 * r, 0.15 * r, 0, TURN))
  // The engine fills whatever path is left with the particle's own colour.
  c.beginPath()
  c.globalAlpha = 1
}

const pumpkin = ({ context: c, particle, radius: r, opacity }: IShapeDrawData) => {
  const { color, face } = colours(particle)
  const at = (points: [number, number][]) => () => points.forEach(([x, y], i) => (i ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r)))
  c.globalAlpha = opacity
  c.fillStyle = STEM
  fill(c, at([[-0.1, -0.55], [-0.02, -0.92], [0.22, -0.86], [0.12, -0.55]]))
  c.fillStyle = color
  c.strokeStyle = 'rgba(0,0,0,0.22)'
  c.lineWidth = r * 0.06
  // The side lobes first, the middle one over them; the outline draws the ribs.
  for (const [x, w, h] of [[-0.42, 0.52, 0.64], [0.42, 0.52, 0.64], [0, 0.56, 0.72]] as const) {
    fill(c, () => c.ellipse(x * r, 0.12 * r, w * r, h * r, 0, 0, TURN))
    c.stroke()
  }
  c.fillStyle = face
  fill(c, at([[-0.52, 0.02], [-0.3, -0.28], [-0.1, 0.02]]))
  fill(c, at([[0.52, 0.02], [0.3, -0.28], [0.1, 0.02]]))
  fill(c, at([[-0.62, 0.24], [-0.36, 0.34], [-0.22, 0.24], [-0.06, 0.38], [0.08, 0.26], [0.24, 0.36], [0.38, 0.24], [0.62, 0.24], [0.34, 0.6], [0.16, 0.5], [0, 0.64], [-0.18, 0.5], [-0.34, 0.6]]))
  c.beginPath()
  c.globalAlpha = 1
}

/** Registers the Halloween shapes the engine has no image for: a flapping bat and a jack-o'-lantern. */
export const loadSpooky = (engine: Tsp) =>
  engine.pluginManager.register((e) => {
    e.pluginManager.addShape(['bat'], () => Promise.resolve({ draw: bat }))
    e.pluginManager.addShape(['pumpkin'], () => Promise.resolve({ draw: pumpkin }))
  })
