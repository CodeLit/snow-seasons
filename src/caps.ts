import type { Container, Particle } from '@tsparticles/engine'
import type { Source } from './art.js'
import type { Ground } from './balls.js'
import { MELT_MS, MELT_REACH } from './melt.js'
import { DECOR } from './looks.js'
import { behind, pileFill } from './page.js'
import { keysOf, load, resample, save, type KeepMode } from './keep.js'
import { COLUMN, PILE_CAP, ROOF_CAP, capFor, deposit, landingColumn, outline, snowColumnAt, surfaceOf, type PileMax, type Run } from './pile.js'

// Snow that settles on the letters of the page headings: each text is painted once on an offscreen canvas, and a flake that
// reaches a glyph pixel stays there (idea after codump, CC BY 4.0, see pile.ts).
const SCAN_MS = 500
const SAVE_MS = 2000
/** A pile is redrawn at most this often, however many flakes land. */
const REDRAW_MS = 100
export const FADE_MS = 800
// A scoop takes the snow this far either side of the press, and only a press this close to the snow itself counts.
const SCOOP_REACH = 12
const SCOOP_SLACK = 6
// A roof is snow on the top edge of a box: thicker than a heading's, built faster, hanging over the sides a little.
const ROOF_OVERHANG = 3
const ROOF_GROWTH = 4
const ICICLE_ROOM = 14
// A capped stretch of snow breaks off every so often, one chunk at a time per element.
const CHUNK_EVERY_MS = [8000, 20000] as const
const CHUNK_RETRY_MS = 2000
const CHUNK_COLUMNS = 6
const CHUNK_FALL_PX = 160
const CHUNK_MS = 650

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
  /** The fill, from the background behind this heading, so a white heading on a dark band gets a light pile on a light page. */
  fill: string
  /** The tallest step between neighbouring columns that still belongs to one line of text, in CSS px. */
  jump: number
  /** Height each melting column loses per millisecond; 0 for a column that is not melting. */
  rate: Float32Array
  /** 1 for a column whose glyphs are selected: no snow settles on it until the selection moves away. */
  held: Uint8Array
  /** How high the snow can get, and how far the canvas reaches past the element on each side. A roof has more of both. */
  cap: number
  overhang: number
  roof: boolean
  /** When the next chunk may break off. */
  chunkAt: number
  /** How far below the element's top its first glyph pixel is: a ball bounces off the letters, not off the empty line box. */
  ink: number
}

export interface Caps extends Ground {
  /**
   * The pile's edge colour and the page's snow (its colour, and whether the page is light). A pile takes the snow colour where its own
   * background is as light or dark as the page's, else the default for what is behind it; read again for when the page changed.
   */
  setLook(edge: string, snow?: { colour: string; light: boolean }): void
  /** `fade` lets the piles dissolve over FADE_MS; either way the flakes stop landing at once. */
  stop(fade?: boolean): void
  /** Melts the pile columns within reach of a page point, so a pointer can draw through the snow. */
  meltAt(x: number, y: number): void
}

/** Paints each word of the element where the browser laid it out, so the mask follows wraps and fonts. */
// Letters on the next line are about a line pitch (1 em or more) away; a cap next to a lowercase letter is a quarter of that.
const LINE_STEP_EM = 0.6

const paintText = (ctx: CanvasRenderingContext2D, el: HTMLElement, box: DOMRect, cap: number) => {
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
      for (const rect of range.getClientRects()) ctx.fillText(text, rect.left - box.left, rect.top - box.top + ascent + cap)
    }
  }
}

const sizeCanvas = (canvas: HTMLCanvasElement, width: number, height: number, cap: number, overhang: number) => {
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.ceil(width * ratio)
  canvas.height = Math.ceil(height * ratio)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  canvas.style.top = `-${cap}px`
  canvas.style.left = `-${overhang}px`
  canvas.getContext('2d')!.setTransform(ratio, 0, 0, ratio, 0, 0)
}

const maskOf = (el: HTMLElement, box: DOMRect, cap: number) => {
  const mask = document.createElement('canvas')
  const width = Math.ceil(box.width)
  const height = Math.ceil(box.height) + cap
  mask.width = width
  mask.height = height
  const ctx = mask.getContext('2d', { willReadFrequently: true })!
  paintText(ctx, el, box, cap)
  return surfaceOf(ctx.getImageData(0, 0, width, height).data, width, height)
}

const inkOf = (surface: Int16Array, cap: number) => {
  let first = Infinity
  for (const row of surface) if (row >= 0 && row < first) first = row
  return Number.isFinite(first) ? first - cap : 0
}

const keyOf = (el: HTMLElement, box: DOMRect, roof: boolean) =>
  roof ? `roof|${box.width}x${box.height}|${getComputedStyle(el).borderTopLeftRadius}` : `${el.textContent}|${getComputedStyle(el).font}|${box.width}x${box.height}`

// The top edge of a rounded box, as the surface snow lands on: the corners curve down, the overhang droops past the edge.
const roofSurface = (width: number, inner: number, radius: number, cap: number) => {
  const surface = new Int16Array(Math.ceil(width / COLUMN))
  for (let c = 0; c < surface.length; c++) {
    const x = (c + 0.5) * COLUMN - ROOF_OVERHANG
    const off = x < 0 || x > inner
    const dx = Math.max(radius - x, x - (inner - radius), 0)
    surface[c] = Math.round(cap + (off ? Math.max(radius, 4) : radius - Math.sqrt(Math.max(0, radius * radius - dx * dx))))
  }
  return surface
}

const draw = (pile: Pile, edge: string, pieces?: Piece[]) => {
  const ctx = pile.canvas.getContext('2d')!
  ctx.clearRect(0, 0, pile.canvas.width, pile.canvas.height)
  if (pieces) {
    lay(ctx, pile, pieces)
    pile.dirty = false
    pile.drawnAt = performance.now()
    return
  }
  ctx.fillStyle = pile.fill
  // A canvas shadow is not scaled by the transform. The edge colour is transparent on a dark page, so there is no rim there.
  ctx.shadowColor = edge
  ctx.shadowBlur = window.devicePixelRatio || 1
  ctx.shadowOffsetY = window.devicePixelRatio || 1
  outline(pile.surface, pile.heights, pile.jump).forEach((run) => fill(ctx, run))
  if (pile.roof) icicles(ctx, pile)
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
const PIECE_STEP = 5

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

/** A few short drips under the lip at both ends of a roof, only where there is snow to hang from. */
const icicles = (ctx: CanvasRenderingContext2D, pile: Pile) => {
  const last = pile.heights.length - 1
  for (const c of [0, 1, last - 1, last]) {
    if (pile.heights[c]! < 2) continue
    const x = (c + 0.5) * COLUMN
    const y = pile.surface[c]! + 1
    ctx.beginPath()
    ctx.moveTo(x - 1.5, y)
    ctx.lineTo(x + 1.5, y)
    ctx.lineTo(x, y + 4 + noise(c) * 5)
    ctx.closePath()
    ctx.fill()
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
const build = (el: HTMLElement, existing: Pile | undefined, roof: boolean, fill: string, pileMax?: PileMax): Pile => {
  const box = el.getBoundingClientRect()
  const cap = capFor(pileMax, roof ? ROOF_CAP : PILE_CAP, box.height, Math.min(window.innerHeight, box.top + window.scrollY))
  const overhang = roof ? ROOF_OVERHANG : 0
  const radius = roof ? Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, box.width / 2) : 0
  const size = roof ? { width: Math.ceil(box.width) + 2 * overhang, height: cap + radius + ICICLE_ROOM } : { width: Math.ceil(box.width), height: Math.ceil(box.height) + cap }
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
    sizeCanvas(canvas, size.width, size.height, cap, overhang)
    surface = roof ? roofSurface(size.width, box.width, radius, cap) : maskOf(el, box, cap)
  } catch (error) {
    // Not in a pile yet, so nothing else would ever remove what was just added.
    if (!existing) release({ el, canvas, positioned })
    throw error
  }
  return { el, canvas, key: keyOf(el, box, roof), surface, heights: new Float32Array(surface.length), held: new Uint8Array(surface.length), fill, dirty: false, drawnAt: 0, ...place(box, overhang, roof ? radius + ICICLE_ROOM : box.height), positioned, jump: parseFloat(getComputedStyle(el).fontSize) * LINE_STEP_EM, rate: new Float32Array(surface.length), cap, overhang, roof, ink: roof ? 0 : inkOf(surface, cap), chunkAt: performance.now() + CHUNK_EVERY_MS[0] + Math.random() * (CHUNK_EVERY_MS[1] - CHUNK_EVERY_MS[0]) }
}

const place = (box: DOMRect, overhang = 0, height = box.height) => ({ left: box.left + window.scrollX - overhang, top: box.top + window.scrollY, width: box.width + 2 * overhang, height })

const release = (pile: Pick<Pile, 'el' | 'canvas' | 'positioned'>) => {
  pile.canvas.remove()
  if (pile.positioned) pile.el.style.position = ''
}

/**
 * Starts settling the flakes of the running container on the elements matching `selector`.
 * `busy` holds everything still while the page is dragged, zoomed or scrolled: no landing, no rebuild, no redraw.
 * `rate` scales how fast the piles grow, read at every landing so a live change applies at once.
 * `meltMs` is how long a melt takes; 0 clears at once. While `onSelect` says yes, selecting a heading's text melts its pile and keeps it bare until the selection moves on.
 * `keep` stores each pile (about every 2 s and when the page is left) and puts it back when the page opens again.
 * `rest` makes the piles drifts of those images (a season that is not snow) instead of snow.
 * `pileMax` is how high the snow gets (`PILE_CAP` px by default, or `'infinite'`; a roof holds the same extra).
 * `roofSelector` puts a snow roof on the top edge of those elements, following their rounded corners (snow only).
 * Where the snow is at its cap, a chunk now and then breaks off and falls (snow only).
 */
export const startCaps = (
  getContainer: () => Container | undefined,
  selector: string,
  edge: string,
  busy: () => boolean,
  rate: () => number = () => 1,
  meltMs: () => number = () => MELT_MS,
  keep?: { mode: KeepMode; season: string },
  rest?: Source[],
  roofSelector?: string,
  onSelect: () => boolean = () => true,
  pileMax?: PileMax
): Caps => {
  const piles = new Map<HTMLElement, Pile>()
  const melting = new Set<Pile>()
  let edgeColor = edge
  let pageSnow: { colour: string; light: boolean } | undefined
  const fillFor = (el: HTMLElement) => (pageSnow && behind(el).light === pageSnow.light ? pageSnow.colour : pileFill(el))
  let selectionMoved = false
  let unsaved = false
  // A column that is melting, or under a selection, is kept as melted.
  const bare = (pile: Pile) => pile.heights.map((h, c) => (pile.held[c] || pile.rate[c]! > 0 ? 0 : h))
  const store = (list: Pile[]) => keep && save(keep.mode, keep.season, new Map(list.filter((pile) => pile.keep).map((pile) => [pile.keep!, bare(pile)])))
  const flush = () => {
    if (!keep || !unsaved) return
    unsaved = false
    store([...piles.values()])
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
    const heads = selector ? [...document.querySelectorAll<HTMLElement>(selector)] : []
    const roofs = roofSelector && !rest ? [...document.querySelectorAll<HTMLElement>(roofSelector)] : []
    const els = new Map<HTMLElement, boolean>([...heads.filter(hasRoom).map((el) => [el, false] as const), ...roofs.filter(hasRoom).map((el) => [el, true] as const)])
    for (const [el, pile] of piles) {
      if (els.has(el)) continue
      // A single-page app swaps its headings without a reload: the snow is saved as the heading leaves.
      store([pile])
      release(pile)
      resizes.unobserve(el)
      piles.delete(el)
    }
    const keys = keep ? keysOf([...heads, ...roofs]) : undefined
    // Read after the departures above, so a heading that returns under the same key finds its snow.
    let book: Map<string, Float32Array> | undefined
    for (const [el, roof] of els) {
      const pile = piles.get(el)
      const box = el.getBoundingClientRect()
      if (pile?.canvas.isConnected && pile.key === keyOf(el, box, roof)) {
        Object.assign(pile, place(box, pile.overhang, roof ? pile.height : box.height))
        continue
      }
      const next = build(el, pile, roof, fillFor(el), pileMax)
      if (keep) {
        // The snow stays through a resize or a font swap (same text), and comes back from storage when the heading is built under another text or after a reload.
        next.keep = keys!.get(el)
        if (pile?.keep && pile.keep !== next.keep) store([pile])
        const was = pile && (roof || pile.key.startsWith(`${el.textContent}|`)) ? pile.heights : (book ??= load(keep.mode, keep.season)).get(next.keep!)
        if (was) {
          next.heights = resample(was, next.heights.length)
          next.dirty = true
        }
      }
      piles.set(el, next)
      resizes.observe(el)
      // A rebuilt pile starts with nothing held: look at the selection again.
      selectionMoved = true
    }
  }
  const resizes = new ResizeObserver(sync)

  // The flake is judged where it is drawn: its position plus the parallax lean, in viewport px.
  const settle = (container: Container, particle: Particle, ratio: number, live: Pile[]) => {
    const x = (particle.position.x + particle.offset.x) / ratio + window.scrollX
    const y = (particle.position.y + particle.offset.y) / ratio + window.scrollY
    for (const pile of live) {
      const column = landingColumn(pile.surface, pile.heights, x - pile.left, y - pile.top + pile.cap)
      if (column < 0 || pile.held[column]) continue
      if (deposit(pile.heights, column, particle.getRadius() / ratio, rate() * (pile.roof ? ROOF_GROWTH : 1), pile.cap)) pile.dirty = true
      // The flake is spent: it falls again from the top, so the flake count stays constant.
      particle.position.x = Math.random() * container.canvas.size.width
      particle.position.y = 0
      return
    }
  }

  // The last CHUNK_COLUMNS columns of the longest stretch at its cap come away and fall; where they land, a few flakes burst out.
  const shed = (container: Container, pile: Pile, now: number) => {
    const full = (c: number) => pile.surface[c]! >= 0 && pile.heights[c]! >= pile.cap - 0.3 && pile.rate[c] === 0
    let end = -1
    let best = 0
    for (let c = 0, run = 0; c < pile.heights.length; c++) {
      run = full(c) ? run + 1 : 0
      if (run > best) [best, end] = [run, c]
    }
    if (best < CHUNK_COLUMNS) {
      pile.chunkAt = now + CHUNK_RETRY_MS
      return
    }
    pile.chunkAt = now + CHUNK_EVERY_MS[0] + Math.random() * (CHUNK_EVERY_MS[1] - CHUNK_EVERY_MS[0])
    const from = end - CHUNK_COLUMNS + 1
    const left = from * COLUMN - pile.overhang
    const top = pile.surface[end]! - pile.cap - pile.heights[end]!
    pile.heights.fill(0, from, end + 1)
    paint(pile)
    const chunk = document.createElement('div')
    chunk.className = 'season-fx-chunk'
    chunk.setAttribute('aria-hidden', 'true')
    chunk.style.cssText = `position:absolute;pointer-events:none;left:${left}px;top:${top}px;width:${CHUNK_COLUMNS * COLUMN}px;height:6px;border-radius:50%;background:${pile.fill};box-shadow:0 1px 0 ${edgeColor}`
    pile.el.append(chunk)
    const drift = (Math.random() - 0.5) * 24
    const fall = chunk.animate(
      [{ transform: 'none', opacity: 1 }, { transform: `translate(${drift}px, ${CHUNK_FALL_PX}px) rotate(${drift * 2}deg)`, opacity: 0.5 }],
      { duration: CHUNK_MS, easing: 'cubic-bezier(0.55, 0, 1, 0.45)' }
    )
    fall.onfinish = () => {
      const box = chunk.getBoundingClientRect()
      chunk.remove()
      if (container.destroyed) return
      // Existing flakes are moved to the spot, so the flake count stays what the level asks for.
      const ratio = container.retina.pixelRatio
      const flakes = container.particles.filter((p) => !p.destroyed)
      for (let i = 0; i < 3 + Math.floor(Math.random() * 3) && flakes.length; i++) {
        const flake = flakes.splice(Math.floor(Math.random() * flakes.length), 1)[0]!
        flake.position.x = (box.left + box.width / 2 + (Math.random() - 0.5) * 16) * ratio
        flake.position.y = (box.top + box.height / 2) * ratio
      }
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

  // The columns whose glyphs the selection covers: a text rect of the range holds a column when the glyph the snow rests on lies inside it, so on a wrapped heading only the selected line's columns count. A roof has no glyphs: any selection in it holds it all.
  const selectedColumns = (pile: Pile, ranges: Range[]) => {
    const held = new Uint8Array(pile.held.length)
    const box = pile.el.getBoundingClientRect()
    for (const range of ranges) {
      if (!range.intersectsNode(pile.el)) continue
      if (pile.roof) held.fill(1)
      else {
        for (const rect of range.getClientRects()) {
          const [top, bottom] = [rect.top - box.top + pile.cap, rect.bottom - box.top + pile.cap]
          const last = Math.min(held.length - 1, Math.floor((rect.right - box.left) / COLUMN - 0.5))
          for (let c = Math.max(0, Math.ceil((rect.left - box.left) / COLUMN - 0.5)); c <= last; c++) if (pile.surface[c]! >= top && pile.surface[c]! <= bottom) held[c] = 1
        }
      }
    }
    return held
  }

  const applySelection = () => {
    const selection = onSelect() ? getSelection() : null
    const ranges = selection?.rangeCount && !selection.isCollapsed ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i)) : []
    for (const pile of piles.values()) {
      const next = selectedColumns(pile, ranges)
      for (let c = 0; c < next.length; c++) {
        // A letter let go of mid-melt keeps the snow it has left.
        if (!next[c] && pile.held[c]) pile.rate[c] = 0
        if (!next[c] || pile.held[c]) continue
        let end = c
        while (next[end + 1] && !pile.held[end + 1]) end++
        meltColumns(pile, c, end)
        c = end
      }
      pile.held = next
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
    container.particles.filter((p) => !DECOR.has(p.group)).forEach((particle) => settle(container, particle, ratio, live))
    if (!rest) live.filter((pile) => now >= pile.chunkAt).forEach((pile) => shed(container, pile, now))
    live.filter((pile) => pile.dirty && now - pile.drawnAt >= REDRAW_MS).forEach(paint)
  }

  const scan = setInterval(sync, SCAN_MS)
  const saver = keep ? setInterval(flush, SAVE_MS) : 0
  document.addEventListener('pagehide', flush)
  const onSelection = () => (selectionMoved = true)
  document.addEventListener('selectionchange', onSelection, { passive: true })
  frame = requestAnimationFrame(step)

  // Snow behind a sheet or a player is not there to touch: what is on top at the point must be the heading, or a page area around it.
  const reaches = (pile: Pile, x: number, y: number) => {
    const top = document.elementFromPoint(x, y)
    return !top || pile.el.contains(top) || top.contains(pile.el)
  }

  // The pile whose snow is under a viewport point, and the column there; a finger's width of slack above it.
  const snowUnder = (x: number, y: number) => {
    const [px, py] = [x + window.scrollX, y + window.scrollY]
    for (const pile of piles.values()) {
      if (rest) continue
      const column = snowColumnAt(pile.surface, pile.heights, pile.rate, pile.jump, px - pile.left, py - pile.top + pile.cap, SCOOP_SLACK)
      if (column >= 0 && !pile.held[column] && reaches(pile, x, y)) return { pile, column }
    }
  }

  const caps: Caps = {
    snowAt: (x, y) => Boolean(snowUnder(x, y)),
    scoop(x, y) {
      const hit = snowUnder(x, y)
      if (!hit) return
      const { pile, column } = hit
      const reach = Math.ceil(SCOOP_REACH / COLUMN)
      let volume = 0
      for (let c = Math.max(0, column - reach); c <= Math.min(pile.heights.length - 1, column + reach); c++) {
        if (pile.surface[c]! < 0 || pile.rate[c]! > 0) continue
        volume += pile.heights[c]! * COLUMN
        pile.heights[c] = 0
      }
      paint(pile)
      return { volume, fill: pile.fill }
    },
    sweep(x, y, r) {
      const [px, py] = [x + window.scrollX, y + window.scrollY]
      let volume = 0
      for (const pile of piles.values()) {
        if (rest || py + r < pile.top - pile.cap || py - r > pile.top + pile.height) continue
        let took = false
        const last = Math.min(pile.heights.length - 1, Math.floor((px + r - pile.left) / COLUMN))
        for (let c = Math.max(0, Math.floor((px - r - pile.left) / COLUMN)); c <= last; c++) {
          const [h, s] = [pile.heights[c]!, pile.surface[c]!]
          const dx = pile.left + (c + 0.5) * COLUMN - px
          if (h <= 0 || s < 0 || pile.held[c] || pile.rate[c]! > 0 || Math.abs(dx) > r) continue
          // The snow is the strip between the top of the drift and the glyph under it; the ball takes a column its chord at that x crosses.
          const ground = pile.top - pile.cap + s
          const chord = Math.sqrt(r * r - dx * dx)
          if (py - chord >= ground || py + chord <= ground - h) continue
          volume += h * COLUMN
          pile.heights[c] = 0
          took = true
        }
        if (took) paint(pile)
      }
      return volume
    },
    solids: () =>
      [...piles.values()].filter(onScreen).map((pile) => {
        const box = pile.el.getBoundingClientRect()
        return { left: box.left, right: box.right, top: box.top + pile.ink, bottom: box.bottom }
      }),
    setLook(color, snow) {
      edgeColor = color
      pageSnow = snow
      piles.forEach((pile) => {
        pile.fill = fillFor(pile.el)
        pile.dirty = true
      })
    },
    meltAt(x, y) {
      for (const pile of piles.values()) {
        if (y < pile.top - pile.cap - MELT_REACH || y > pile.top + pile.height) continue
        if (!reaches(pile, x - window.scrollX, y - window.scrollY)) continue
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
