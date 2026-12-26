import type { Container } from '@tsparticles/engine'

export const SETTLE_MS = 250

type Listener = [type: string, fn: (event: Event) => void]
type HasHover = { interactivity?: { events: { onHover: { enable: boolean } } } }

export interface HoverGate {
  /** Flakes may react to the cursor: a fine pointer and nothing being dragged, zoomed or scrolled. */
  allowed(): boolean
  /** The page is being dragged, zoomed or scrolled: piles hold still. Unlike `allowed` it ignores the pointer type. */
  busy(): boolean
  stop(): void
}

/**
 * Tracks whether the page is being moved by the user. `onChange` fires when `allowed()` flips.
 * `target` and `matchMedia` are injectable so the gate runs against synthetic events in tests.
 */
export const createHoverGate = (
  onChange: () => void,
  target: EventTarget = window,
  matchMedia: (query: string) => MediaQueryList = (query) => window.matchMedia(query)
): HoverGate => {
  const fine = matchMedia('(pointer: fine)')
  let pressed = false
  let dragging = false
  let gesturing = false
  let settling = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const busy = () => pressed || dragging || gesturing || settling
  const allowed = () => fine.matches && !busy()
  let last = allowed()
  const update = () => {
    const now = allowed()
    if (now === last) return
    last = now
    onChange()
  }
  const set = (flag: 'pressed' | 'dragging' | 'gesturing', on: boolean) => {
    if (flag === 'pressed') pressed = on
    else if (flag === 'dragging') dragging = on
    else gesturing = on
    update()
  }
  // Wheel, ctrl+wheel zoom and scroll: off now, back 250 ms after the last one. A scroll also makes the browser fire a
  // synthetic pointermove under a still cursor, which must not switch the reaction back on early.
  const settle = () => {
    settling = true
    clearTimeout(timer)
    timer = setTimeout(() => {
      settling = false
      update()
    }, SETTLE_MS)
    update()
  }

  const endDrag = () => {
    pressed = false
    set('dragging', false)
  }

  const listeners: Listener[] = [
    ['pointerdown', () => set('pressed', true)],
    ['pointerup', () => set('pressed', false)],
    // Safety net: a release outside the window never reaches us, but the next move says no button is down.
    ['pointermove', (e) => (e as PointerEvent).buttons === 0 && set('pressed', false)],
    // A native drag (a link, an image, a selection) cancels the pointer while the button is still down: pointercancel is not a release,
    // and no pointerup follows, so the end of the drag is also the release.
    ['dragstart', () => set('dragging', true)],
    ['dragend', endDrag],
    ['drop', endDrag],
    ['wheel', settle],
    ['scroll', settle],
    ['gesturestart', () => set('gesturing', true)],
    ['gestureend', () => set('gesturing', false)]
  ]
  for (const [type, fn] of listeners) target.addEventListener(type, fn, { capture: true, passive: true })
  fine.addEventListener('change', update)

  return {
    allowed,
    busy,
    stop() {
      clearTimeout(timer)
      fine.removeEventListener('change', update)
      for (const [type, fn] of listeners) target.removeEventListener(type, fn, { capture: true })
    }
  }
}

/**
 * tsParticles v4 copies the interactivity options onto every particle when it is created, and the interactors read that
 * copy first. So the switch goes on the container (for flakes born later) and on each flake alive now.
 */
export const setHover = (container: Container | undefined, on: boolean): void => {
  if (!container) return
  const holders = [container.actualOptions, ...container.particles.filter(() => true)] as HasHover[]
  for (const holder of holders) if (holder.interactivity) holder.interactivity.events.onHover.enable = on
}
