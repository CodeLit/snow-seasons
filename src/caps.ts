import type { Container, Particle } from '@tsparticles/engine'
import type { Source } from './art.js'
import { MELT_MS, MELT_REACH } from './melt.js'
import { keyOf as keepKey, load, resample, save, type KeepMode } from './keep.js'
import { COLUMN, PILE_CAP, deposit, landingColumn, outline, surfaceOf, type Run } from './pile.js'

// Snow that settles on the letters of the page headings: each text is painted once on an offscreen canvas, and a flake that
// reaches a glyph pixel stays there (idea after codump, CC BY 4.0, see pile.ts).
const SCAN_MS = 500
const SAVE_MS = 2000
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
  /** The key the heights are kept under, when they are kept. */
  keep?: string
  /** The tallest step between neighbouring columns that still belongs to one line of text, in CSS px. */
  jump: number
  /** Height each melting column loses per millisecond; 0 for a column that is not melting. */
  rate: Float32Array
  /** The selection covers the heading: no snow settles on it until the selection moves away. */
  held: boolean
}

export interface Caps {
  setEdge(color: string): void
  /** `fade` lets the piles dissolve over FADE_MS; either way the flakes stop landing at once. */
  stop(fade?: boolean): void
  /** Melts the pile columns within reach of a page point, so a pointer can draw through the snow. */
  meltAt(x: number, y: number): void
}

/** Paints each word of the element where the browser laid it out, so the mask follows wraps and fonts. */
// Letters on the next line are about a line pitch (1 em or more) away; a cap next to a lowercase letter is a quarter of that.
const LINE_STEP_EM = 0.6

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
      // Marks (the breve of й, the dots of ё) are not surfaces: snow rests on the letter under them.
      const shown = word[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
      const text = style.textTransform === 'uppercase' ? shown.toUpperCase() : shown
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

const draw = (pile: Pile, edge: string, pieces?: Piece[]) => {
  const ctx = pile.canvas.getContext('2d')!
  ctx.clearRect(0, 0, pile.canvas.width, pile.canvas.height)
  if (pieces) {
    lay(ctx, pile, pieces)
    pile.dirty = false
    pile.drawnAt = performance.now()
    return
  }
  ctx.fillStyle = PILE_COLOR
  // A canvas shadow is not scaled by the transform. The edge colour is transparent on a dark page, so there is no rim there.
  ctx.shadowColor = edge
  ctx.shadowBlur = window.devicePixelRatio || 1
  ctx.shadowOffsetY = window.devicePixelRatio || 1
  outline(pile.surface, pile.heights, pile.jump).forEach((run) => fill(ctx, run))
  pile.dirty = false
  pile.drawnAt = performance.now()
}

type Piece = { image: HTMLImageElement; ratio: number }

// A stable pseudo-random number in [0, 1) for a position, so a redraw never shuffles the pieces.
const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
/** Columns between two resting pieces. */
const PIECE_STEP = 3

/** The drift of a season that is not snow: pieces of its own art, tilted every which way along the run, instead of one smooth shape. */
const lay = (ctx: CanvasRenderingContext2D, pile: Pile, pieces: Piece[]) => {
  const ready = pieces.filter(({ image }) => image.complete && image.naturalWidth > 0)
  if (!ready.length) return
  for (const { x, top, base } of outline(pile.surface, pile.heights, pile.jump)) {
    for (let i = 0; i < x.length; i += PIECE_STEP) {
      const luck = noise(x[i]!)
      const { image, ratio } = ready[Math.floor(luck * ready.length)]!
      const size = 6 + noise(x[i]! + 1) * 5
      const [w, h] = ratio >= 1 ? [size, size / ratio] : [size * ratio, size]
      ctx.save()
      ctx.translate(x[i]!, (top[i]! + base[i]!) / 2 - size * 0.15)
      ctx.rotate((luck * 2 - 1) * Math.PI)
      ctx.drawImage(image, -w / 2, -h / 2, w, h)
      ctx.restore()
    }
  }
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
  return { el, canvas, key: keyOf(el, box), surface, heights: new Float32Array(surface.length), dirty: false, drawnAt: 0, ...place(box), positioned, jump: parseFloat(getComputedStyle(el).fontSize) * LINE_STEP_EM, rate: new Float32Array(surface.length), held: false }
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
 * `meltMs` is how long a melt takes; 0 clears at once. Selecting a heading's text melts its pile and keeps it bare until the selection moves on.
 * `keep` stores each pile (about every 2 s and when the page is left) and puts it back when the page opens again.
 * `rest` makes the piles drifts of those images (a season that is not snow) instead of snow.
 */
export const startCaps = (
  getContainer: () => Container | undefined,
  selector: string,
  edge: string,
  busy: () => boolean,
  rate: () => number = () => 1,
  meltMs: () => number = () => MELT_MS,
  keep?: { mode: KeepMode; season: string },
  rest?: Source[]
): Caps => {
  const piles = new Map<HTMLElement, Pile>()
  const melting = new Set<Pile>()
  let edgeColor = edge
  let selectionMoved = false
  const kept = keep ? load(keep.mode, keep.season) : new Map<string, Float32Array>()
  let unsaved = false
  // A column that is melting, or under a selection, is kept as melted.
  const bare = (pile: Pile) => pile.heights.map((h, c) => (pile.held || pile.rate[c]! > 0 ? 0 : h))
  const flush = () => {
    if (!keep || !unsaved) return
    unsaved = false
    save(keep.mode, keep.season, new Map([...piles.values()].filter((pile) => pile.keep).map((pile) => [pile.keep!, bare(pile)])))
  }
  const pieces = rest?.map(({ src, width, height }): Piece => {
    const image = new Image()
    image.onload = () => piles.forEach((pile) => (pile.dirty = true))
    image.src = src
    return { image, ratio: width / height }
  })
  const paint = (pile: Pile) => {
    draw(pile, edgeColor, pieces)
    unsaved = true
  }

  // A heading is rebuilt only when its text, font or size changed.
  const sync = () => {
    if (busy() || document.hidden) return
    // A heading that takes no room (a hidden panel's) has no glyphs to mask, and reading its empty canvas throws.
    const matches = [...document.querySelectorAll<HTMLElement>(selector)]
    const els = new Set(matches.filter(hasRoom))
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
      const next = build(el, pile)
      if (keep) {
        // The snow stays through a resize or a font swap (same text), and comes back from storage the first time the heading is built.
        next.keep = keepKey(el, matches.indexOf(el))
        const was = pile && pile.key.startsWith(`${el.textContent}|`) ? pile.heights : kept.get(next.keep)
        if (was) {
          next.heights = resample(was, next.heights.length)
          next.dirty = true
        }
      }
      piles.set(el, next)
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

  // Columns from..to (inclusive) lose their snow over the melt time; the piles left with nothing to do drop out of `melting`.
  const meltColumns = (pile: Pile, from: number, to: number) => {
    const ms = meltMs()
    for (let c = Math.max(0, from); c <= Math.min(pile.heights.length - 1, to); c++) {
      if (pile.heights[c]! <= 0 || pile.rate[c]! > 0) continue
      if (ms > 0) pile.rate[c] = pile.heights[c]! / ms
      else pile.heights[c] = 0
    }
    if (ms > 0) melting.add(pile)
    else paint(pile)
  }

  const thaw = (pile: Pile, elapsed: number) => {
    let left = false
    for (let c = 0; c < pile.rate.length; c++) {
      if (pile.rate[c]! <= 0) continue
      pile.heights[c] = Math.max(0, pile.heights[c]! - pile.rate[c]! * elapsed)
      if (pile.heights[c] === 0) pile.rate[c] = 0
      else left = true
    }
    paint(pile)
    if (!left) melting.delete(pile)
  }

  const applySelection = () => {
    const selection = getSelection()
    for (const pile of piles.values()) {
      const covered = Boolean(selection?.rangeCount) && !selection!.isCollapsed && selection!.getRangeAt(0).intersectsNode(pile.el)
      if (covered && !pile.held) meltColumns(pile, 0, pile.heights.length - 1)
      pile.held = covered
    }
  }

  let frame = 0
  let last = performance.now()
  const step = () => {
    frame = requestAnimationFrame(step)
    const now = performance.now()
    const elapsed = now - last
    last = now
    // A melt runs on even while the page is busy: selecting text is a drag.
    if (selectionMoved) {
      selectionMoved = false
      applySelection()
    }
    melting.forEach((pile) => thaw(pile, elapsed))
    const container = getContainer()
    if (!container || busy() || !piles.size) return
    // shortcut: a heading inside a scroller other than the window is re-measured by the scan only, so its pile can lag half a second; upgrade by listening to that scroller.
    const live = [...piles.values()].filter(onScreen)
    if (!live.length) return
    const ratio = container.retina.pixelRatio
    const open = live.filter((pile) => !pile.held)
    container.particles.filter(() => true).forEach((particle) => settle(container, particle, ratio, open))
    live.filter((pile) => pile.dirty && now - pile.drawnAt >= REDRAW_MS).forEach(paint)
  }

  const scan = setInterval(sync, SCAN_MS)
  const saver = keep ? setInterval(flush, SAVE_MS) : 0
  document.addEventListener('pagehide', flush)
  const onSelection = () => (selectionMoved = true)
  document.addEventListener('selectionchange', onSelection, { passive: true })
  frame = requestAnimationFrame(step)

  const caps: Caps = {
    setEdge(color) {
      edgeColor = color
      piles.forEach((pile) => (pile.dirty = true))
    },
    meltAt(x, y) {
      for (const pile of piles.values()) {
        if (y < pile.top - PILE_CAP - MELT_REACH || y > pile.top + pile.height) continue
        const reach = Math.ceil(MELT_REACH / COLUMN)
        const column = Math.floor((x - pile.left) / COLUMN)
        meltColumns(pile, column - reach, column + reach)
      }
    },
    stop(fade = false) {
      flush()
      cancelAnimationFrame(frame)
      clearInterval(scan)
      clearInterval(saver)
      document.removeEventListener('pagehide', flush)
      document.removeEventListener('selectionchange', onSelection)
      melting.clear()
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
