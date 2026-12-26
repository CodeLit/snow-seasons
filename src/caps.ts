import type { Container, Particle } from '@tsparticles/engine'
import { PILE_CAP, deposit, landingColumn, outline, surfaceOf, type Run } from './pile.js'

// Snow that settles on the letters of the page headings: each text is painted once on an offscreen canvas, and a flake that
// reaches a glyph pixel stays there (idea after codump, CC BY 4.0, see pile.ts).
const SCAN_MS = 500
/** A pile is redrawn at most this often, however many flakes land. */
const REDRAW_MS = 100
const PILE_COLOR = '#f4f7fb'
export const FADE_MS = 800

type Pile = {
  el: HTMLElement
  canvas: HTMLCanvasElement
  key: string
  surface: Int16Array
  heights: Float32Array
  dirty: boolean
  drawnAt: number
  /** The heading's box in page coordinates, measured by the scan, so a frame needs no layout read. */
  left: number
  top: number
  width: number
  height: number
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

const draw = (pile: Pile, edge: string) => {
  const ctx = pile.canvas.getContext('2d')!
  ctx.clearRect(0, 0, pile.canvas.width, pile.canvas.height)
  ctx.fillStyle = PILE_COLOR
  // A canvas shadow is not scaled by the transform. The edge colour is transparent on a dark page, so there is no rim there.
  ctx.shadowColor = edge
  ctx.shadowBlur = window.devicePixelRatio || 1
  ctx.shadowOffsetY = window.devicePixelRatio || 1
  outline(pile.surface, pile.heights).forEach((run) => fill(ctx, run))
  pile.dirty = false
  pile.drawnAt = performance.now()
}

/** One filled shape per run: a curve through the snow tops, back along the glyph tops. */
const fill = (ctx: CanvasRenderingContext2D, { x, top, base }: Run) => {
  const last = x.length - 1
  const edges = [x[0]! - 0.5, x[last]! + 0.5]
  ctx.beginPath()
  ctx.moveTo(edges[0]!, base[0]!)
  for (let i = 0; i < last; i++) ctx.quadraticCurveTo(x[i]!, top[i]!, (x[i]! + x[i + 1]!) / 2, (top[i]! + top[i + 1]!) / 2)
  ctx.quadraticCurveTo(x[last]!, top[last]!, edges[1]!, base[last]!)
  for (let i = last; i >= 0; i--) ctx.lineTo(x[i]!, base[i]!)
  ctx.closePath()
  ctx.fill()
}

export const hasRoom = (el: HTMLElement) => el.offsetWidth > 0 && el.offsetHeight > 0

const onScreen = ({ top, height }: Pile) => {
  const y = top - window.scrollY
  return y + height > 0 && y < window.innerHeight
}

/** A pile for the element: the canvas is its child, so scrolling moves the pile with the text. */
const build = (el: HTMLElement, existing?: Pile): Pile => {
  const box = el.getBoundingClientRect()
  const canvas = existing?.canvas ?? document.createElement('canvas')
  const positioned = existing?.positioned ?? getComputedStyle(el).position === 'static'
  if (!existing) {
    canvas.className = 'season-fx-pile'
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.cssText = `position:absolute;left:0;pointer-events:none`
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
  return { el, canvas, key: keyOf(el, box), surface, heights: new Float32Array(surface.length), dirty: false, drawnAt: 0, ...place(box), positioned }
}

const place = (box: DOMRect) => ({ left: box.left + window.scrollX, top: box.top + window.scrollY, width: box.width, height: box.height })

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
      const box = el.getBoundingClientRect()
      if (pile?.canvas.isConnected && pile.key === keyOf(el, box)) {
        Object.assign(pile, place(box))
        continue
      }
      piles.set(el, build(el, pile))
      resizes.observe(el)
    }
  }
  const resizes = new ResizeObserver(sync)

  // The flake is judged where it is drawn: its position plus the parallax lean, in viewport px.
  const settle = (container: Container, particle: Particle, ratio: number, live: Pile[]) => {
    const x = (particle.position.x + particle.offset.x) / ratio + window.scrollX
    const y = (particle.position.y + particle.offset.y) / ratio + window.scrollY
    for (const pile of live) {
      const column = landingColumn(pile.surface, pile.heights, x - pile.left, y - pile.top + PILE_CAP)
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
    // shortcut: a heading inside a scroller other than the window is re-measured by the scan only, so its pile can lag half a second; upgrade by listening to that scroller.
    const live = [...piles.values()].filter(onScreen)
    if (!live.length) return
    const ratio = container.retina.pixelRatio
    container.particles.filter(() => true).forEach((particle) => settle(container, particle, ratio, live))
    const now = performance.now()
    live.filter((pile) => pile.dirty && now - pile.drawnAt >= REDRAW_MS).forEach((pile) => draw(pile, edgeColor))
  }

  const scan = setInterval(sync, SCAN_MS)
  frame = requestAnimationFrame(step)

  const caps: Caps = {
    setEdge(color) {
      edgeColor = color
      piles.forEach((pile) => (pile.dirty = true))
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
