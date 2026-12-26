import type { Container } from '@tsparticles/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SETTLE_MS, createHoverGate, setHover } from '../src/hoverGate'

type Hover = { interactivity: { events: { onHover: { enable: boolean } } } }
const hover = (): Hover => ({ interactivity: { events: { onHover: { enable: true } } } })

// A container whose options and every particle carry their own copy of the hover flag, like tsParticles v4 makes them.
const makeContainer = (flakes = 4) => {
  const options = hover()
  const particles = Array.from({ length: flakes }, hover)
  const container = { actualOptions: options, particles: { filter: (fn: () => boolean) => particles.filter(fn) } } as unknown as Container
  const flags = () => [options, ...particles].map((h) => h.interactivity.events.onHover.enable)
  return { container, particles, flags }
}

const media = (matches: boolean) => {
  const listeners = new Set<() => void>()
  const list = {
    matches,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn)
  }
  return { list, flip: (next: boolean) => ((list.matches = next), listeners.forEach((fn) => fn())) }
}

const setup = (fine = true) => {
  const target = new EventTarget()
  const pointer = media(fine)
  const world = makeContainer()
  const gate = createHoverGate(() => setHover(world.container, gate.allowed()), target, () => pointer.list as unknown as MediaQueryList)
  const fire = (type: string, props: object = {}) => target.dispatchEvent(Object.assign(new Event(type), props))
  return { gate, fire, pointer, ...world }
}

const allOn = (flags: boolean[]) => expect(flags.every(Boolean)).toBe(true)
const allOff = (flags: boolean[]) => expect(flags.some(Boolean)).toBe(false)

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('hover gate', () => {
  it('switches the container options and every flake off while a button is down, and back on at release', () => {
    const { fire, flags } = setup()
    fire('pointerdown', { buttons: 1 })
    allOff(flags())
    fire('pointermove', { buttons: 1 })
    allOff(flags())
    fire('pointerup', { buttons: 0 })
    allOn(flags())
  })

  it('treats a move with no button as the release when the pointerup never arrived', () => {
    const { fire, flags } = setup()
    fire('pointerdown', { buttons: 1 })
    fire('pointermove', { buttons: 0 })
    allOn(flags())
  })

  it('stays off through a native drag, where pointercancel is not a release', () => {
    const { fire, flags } = setup()
    fire('pointerdown', { buttons: 1 })
    fire('dragstart')
    fire('pointercancel', { buttons: 0 })
    fire('pointermove', { buttons: 0 })
    allOff(flags())
    fire('dragend')
    allOn(flags())
  })

  it('the end of a native drag is also the release: no pointerup or pointermove follows it', () => {
    const { fire, flags } = setup()
    fire('pointerdown', { buttons: 1 })
    fire('dragstart')
    fire('pointercancel', { buttons: 0 })
    fire('dragend')
    allOn(flags())
  })

  it('a drop also ends the drag', () => {
    const { fire, flags } = setup()
    fire('dragstart')
    allOff(flags())
    fire('drop')
    allOn(flags())
  })

  it.each([
    ['wheel', {}],
    ['wheel', { ctrlKey: true }],
    ['scroll', {}]
  ])('%s %j turns it off and back on 250 ms after the last event', (type, props) => {
    const { fire, flags } = setup()
    fire(type, props)
    allOff(flags())
    vi.advanceTimersByTime(SETTLE_MS - 1)
    fire(type, props)
    vi.advanceTimersByTime(SETTLE_MS - 1)
    allOff(flags())
    vi.advanceTimersByTime(1)
    allOn(flags())
  })

  it('does not come back early on the synthetic pointermove a scroll causes under a still cursor', () => {
    const { fire, flags } = setup()
    fire('scroll')
    fire('pointermove', { buttons: 0 })
    allOff(flags())
    vi.advanceTimersByTime(SETTLE_MS)
    allOn(flags())
  })

  it('follows pinch gestures', () => {
    const { fire, flags } = setup()
    fire('gesturestart')
    allOff(flags())
    fire('gestureend')
    allOn(flags())
  })

  it('never allows the reaction on a pointer that is not fine, and starts when one appears', () => {
    const { gate, fire, pointer, flags } = setup(false)
    expect(gate.allowed()).toBe(false)
    fire('pointerup')
    expect(gate.allowed()).toBe(false)
    pointer.flip(true)
    allOn(flags())
    pointer.flip(false)
    allOff(flags())
  })

  it('reports busy for piles regardless of the pointer type', () => {
    const { gate, fire } = setup(false)
    expect(gate.busy()).toBe(false)
    fire('pointerdown')
    expect(gate.busy()).toBe(true)
    fire('pointerup')
    fire('scroll')
    expect(gate.busy()).toBe(true)
    vi.advanceTimersByTime(SETTLE_MS)
    expect(gate.busy()).toBe(false)
  })

  it('hands flakes born while it is off the off container options', () => {
    const { fire, container } = setup()
    fire('pointerdown')
    const options = container.actualOptions as unknown as Hover
    expect(options.interactivity.events.onHover.enable).toBe(false)
  })

  it('stops listening', () => {
    const { gate, fire, flags } = setup()
    gate.stop()
    fire('pointerdown')
    allOn(flags())
  })
})
