import type { Engine } from '@tsparticles/engine'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadSpooky, wingLift } from '../src/spooky'

type Draw = (data: unknown) => void
const RADIUS = 20

const drawers = async () => {
  const found: Record<string, Draw> = {}
  const pluginManager = {
    addShape: ([name]: string[], init: () => Promise<{ draw: Draw }>) => void init().then((drawer) => (found[name!] = drawer.draw))
  }
  await loadSpooky({ pluginManager: { register: async (load: (e: unknown) => void) => load({ pluginManager }) } } as unknown as Engine)
  return found
}

// A context that only records where the path goes.
const record = () => {
  const xs: number[] = []
  const ys: number[] = []
  const fills: string[] = []
  const at = (...points: number[]) => points.forEach((v, i) => (i % 2 ? ys : xs).push(v))
  const context = {
    fillStyle: '',
    beginPath() {},
    stroke() {},
    fill: () => fills.push(context.fillStyle),
    moveTo: at,
    lineTo: at,
    quadraticCurveTo: (_cx: number, _cy: number, x: number, y: number) => at(x, y),
    ellipse: (x: number, y: number) => at(x, y),
    arc: (x: number, y: number) => at(x, y)
  }
  return { context, xs, ys, fills }
}

const draw = (shape: Draw, shapeData: object) => {
  const seen = record()
  shape({ context: seen.context, particle: { id: 1, shapeData }, radius: RADIUS, opacity: 1 })
  return seen
}

afterEach(() => vi.restoreAllMocks())

describe('spooky shapes', () => {
  it('flaps the bat without ever narrowing it: the tips move, the span stays', async () => {
    const { bat } = await drawers()
    const tops = [0, 105, 210, 315].map((now) => {
      vi.spyOn(performance, 'now').mockReturnValue(now)
      const { xs, ys, fills } = draw(bat!, { color: '#111111' })
      expect(Math.max(...xs) - Math.min(...xs)).toBe(2 * RADIUS)
      expect(new Set(fills)).toEqual(new Set(['#111111']))
      // The first point out at the full span is a wing tip.
      return ys[xs.findIndex((x) => Math.abs(x) === RADIUS)]!.toFixed(1)
    })
    expect(new Set(tops).size).toBeGreaterThan(1)
    expect(wingLift(0, 1)).not.toBe(wingLift(0, 2))
  })

  it('draws a jack-o\'-lantern with its face in the second colour', async () => {
    const { pumpkin } = await drawers()
    const { fills } = draw(pumpkin!, { color: '#ff8800', face: '#220000' })
    expect(fills).toContain('#ff8800')
    expect(fills.filter((colour) => colour === '#220000')).toHaveLength(3)
  })
})
