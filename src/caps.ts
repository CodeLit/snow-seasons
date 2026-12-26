import type { Container, Particle } from '@tsparticles/engine'
import { COLUMN, PILE_CAP, deposit, landingColumn, surfaceOf } from './pile.js'

// Snow that settles on the letters of the page headings: each text is painted once on an offscreen canvas, and a flake that
// reaches a glyph pixel stays there (idea after codump, CC BY 4.0, see pile.ts).
const SCAN_MS = 500
const PILE_COLOR = '#ffffff'
const PILE_ALPHA = 0.95
export const FADE_MS = 800

type Pile = {
  el: HTMLElement
  canvas: HTMLCanvasElement
  key: string
  surface: Int16Array
  heights: Float32Array
  dirty: boolean
  rect: DOMRect
  /** Whether this module made the heading `position: relative`, so it can be put back. */
  positioned: boolean
}

export interface Caps {
  setEdge(color: string): void
  /** `fade` lets the piles dissolve over FADE_MS; either way the flakes stop landing at once. */
  stop(fade?: boolean): void
}

/** Paints each word of the element where the browser laid it out, so the mask follows wraps and fonts. */
const paintText = (ctx: CanvasRenderingContext2D, el: HTMLElement, box: DOMRect) => {
  const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const style = getComputedStyle(node.parentElement!)
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    ctx.letterSpacing = style.letterSpacing
    for (const word of node.nodeValue!.matchAll(/\S+/g)) {
      range.setStart(node, word.index)
      range.setEnd(node, word.index + word[0].length)
      const text = style.textTransform === 'uppercase' ? word[0].toUpperCase() : word[0]
      const ascent = ctx.measureText(text).fontBoundingBoxAscent
      for (const rect of range.getClientRects()) ctx.fillText(text, rect.left - box.left, rect.top - box.top + ascent + PILE_CAP)
    }
  }
}

const sizeCanvas = (canvas: HTMLCanvasElement, width: number, height: number) => {
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.ceil(width * ratio)
  canvas.height = Math.ceil(height * ratio)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  canvas.style.top = `-${PILE_CAP}px`
  canvas.getContext('2d')!.setTransform(ratio, 0, 0, ratio, 0, 0)
}

const maskOf = (el: HTMLElement, box: DOMRect) => {
  const mask = document.createElement('canvas')
  const width = Math.ceil(box.width)
  const height = Math.ceil(box.height) + PILE_CAP
  mask.width = width
  mask.height = height
  const ctx = mask.getContext('2d', { willReadFrequently: true })!
  paintText(ctx, el, box)
  return surfaceOf(ctx.getImageData(0, 0, width, height).data, width, height)
}

const keyOf = (el: HTMLElement, box: DOMRect) => `${el.textContent}|${getComputedStyle(el).font}|${box.width}x${box.height}`

const draw = (pile: Pile) => {
  const ctx = pile.canvas.getContext('2d')!
  ctx.clearRect(0, 0, pile.canvas.width, pile.canvas.height)
  ctx.globalAlpha = PILE_ALPHA
  ctx.fillStyle = PILE_COLOR
  pile.heights.forEach((height, column) => {
    if (height > 0) ctx.fillRect(column * COLUMN, pile.surface[column]! - height, COLUMN, height)
  })
  pile.dirty = false
}

export const hasRoom = (el: HTMLElement) => el.offsetWidth > 0 && el.offsetHeight > 0

const onScreen = ({ rect }: Pile) => rect.bottom > 0 && rect.top < window.innerHeight

/** A pile for the element: the canvas is its child, so scrolling moves the pile with the text. */
const build = (el: HTMLElement, edge: string, existing?: Pile): Pile => {
  const box = el.getBoundingClientRect()
  const canvas = existing?.canvas ?? document.createElement('canvas')
  const positioned = existing?.positioned ?? getComputedStyle(el).position === 'static'
  if (!existing) {
    canvas.className = 'season-fx-pile'
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.cssText = `position:absolute;left:0;pointer-events:none;filter:drop-shadow(0 1px 1px ${edge})`
  }
  if (positioned) el.style.position = 'relative'
  if (!canvas.isConnected) el.append(canvas)
  let surface: Int16Array
  try {
    sizeCanvas(canvas, Math.ceil(box.width), Math.ceil(box.height) + PILE_CAP)
    surface = maskOf(el, box)
  } catch (error) {
    // Not in a pile yet, so nothing else would ever remove what was just added.
    if (!existing) release({ el, canvas, positioned })
    throw error
  }
  return { el, canvas, key: keyOf(el, box), surface, heights: new Float32Array(surface.length), dirty: false, rect: box, positioned }
}

const release = (pile: Pick<Pile, 'el' | 'canvas' | 'positioned'>) => {
  pile.canvas.remove()
  if (pile.positioned) pile.el.style.position = ''
}

/**
 * Starts settling the flakes of the running container on the elements matching `selector`.
 * `busy` holds everything still while the page is dragged, zoomed or scrolled: no landing, no rebuild, no redraw.
 * `rate` scales how fast the piles grow, read at every landing so a live change applies at once.
 */
export const startCaps = (getContainer: () => Container | undefined, selector: string, edge: string, busy: () => boolean, rate: () => number = () => 1): Caps => {
  const piles = new Map<HTMLElement, Pile>()
  let edgeColor = edge

  // A heading is rebuilt only when its text, font or size changed.
  const sync = () => {
    if (busy() || document.hidden) return
    // A heading that takes no room (a hidden panel's) has no glyphs to mask, and reading its empty canvas throws.
    const els = new Set([...document.querySelectorAll<HTMLElement>(selector)].filter(hasRoom))
    for (const [el, pile] of piles) {
      if (els.has(el)) continue
      release(pile)
      resizes.unobserve(el)
      piles.delete(el)
    }
    for (const el of els) {
      const pile = piles.get(el)
      if (pile?.canvas.isConnected && pile.key === keyOf(el, el.getBoundingClientRect())) continue
      piles.set(el, build(el, edgeColor, pile))
      resizes.observe(el)
    }
  }
  const resizes = new ResizeObserver(sync)

  // The flake is judged where it is drawn: its position plus the parallax lean, in viewport px.
  const settle = (container: Container, particle: Particle, ratio: number, live: Pile[]) => {
    const x = (particle.position.x + particle.offset.x) / ratio
    const y = (particle.position.y + particle.offset.y) / ratio
    for (const pile of live) {
      const column = landingColumn(pile.surface, pile.heights, x - pile.rect.left, y - pile.rect.top + PILE_CAP)
      if (column < 0) continue
      if (deposit(pile.heights, column, particle.getRadius() / ratio, rate())) pile.dirty = true
      // The flake is spent: it falls again from the top, so the flake count stays constant.
      particle.position.x = Math.random() * container.canvas.size.width
      particle.position.y = 0
      return
    }
  }

  let frame = 0
  const step = () => {
    frame = requestAnimationFrame(step)
    const container = getContainer()
    if (!container || busy() || !piles.size) return
    const live = [...piles.values()].filter((pile) => {
      pile.rect = pile.el.getBoundingClientRect()
      return onScreen(pile)
    })
    if (!live.length) return
    const ratio = container.retina.pixelRatio
    container.particles.filter(() => true).forEach((particle) => settle(container, particle, ratio, live))
    live.filter((pile) => pile.dirty).forEach(draw)
  }

  const scan = setInterval(sync, SCAN_MS)
  frame = requestAnimationFrame(step)

  const caps: Caps = {
    setEdge(color) {
      edgeColor = color
      piles.forEach((pile) => (pile.canvas.style.filter = `drop-shadow(0 1px 1px ${color})`))
    },
    stop(fade = false) {
      cancelAnimationFrame(frame)
      clearInterval(scan)
      resizes.disconnect()
      const gone = [...piles.values()]
      piles.clear()
      if (!fade) return gone.forEach(release)
      for (const pile of gone) {
        pile.canvas.style.transition = `opacity ${FADE_MS}ms ease`
        pile.canvas.style.opacity = '0'
      }
      setTimeout(() => gone.forEach(release), FADE_MS)
    }
  }
  // Everything above is already running, so a throw here must still tear it down: the caller never gets `caps` to stop.
  try {
    sync()
  } catch (error) {
    caps.stop()
    throw error
  }
  void document.fonts?.ready.then(sync)
  return caps
}
