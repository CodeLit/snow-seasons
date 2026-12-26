import type { Container, ISourceOptions } from '@tsparticles/engine'
import { FADE_MS, startCaps, type Caps } from './caps.js'
import { createHoverGate, setHover, type HoverGate } from './hoverGate.js'
import { MELT_MS, startMelt } from './melt.js'
import type { KeepMode } from './keep.js'
import { carryOver, snapshot, type Spot } from './morph.js'
import { DEFAULT_INTENSITY, WIDE_FROM, buildOptions, countScale, groupCounts, paceScale, type Tokens, type Tuning } from './looks.js'
import { activeSeason, seasonOverride, type Season, type SeasonOverride } from './season.js'

/** The slice of the tsParticles engine the controller uses; a test passes a fake one. */
export interface Engine {
  load(args: { element: HTMLElement; options: ISourceOptions }): Promise<Container | undefined>
}

export interface SeasonFxOptions extends Partial<Tuning> {
  /** Forces a season, or `'off'`. Default: the season of today's date. */
  season?: SeasonOverride
  /** Read `?season=<id>|off` and `?snow=1` from the URL. Default true. */
  urlOverride?: boolean
  /** How much of the effect, 0 to 1, like a volume knob. 0.5 is the reference look; 1 doubles the flakes and the pile growth. Default: the stored level, else 0.5. */
  intensity?: number
  /** Fades the effect out and keeps the level for the next unmute. Default: the stored state, else false. */
  muted?: boolean
  /** localStorage key of the persisted level and mute. Default `seasonFx`. */
  storageKey?: string
  /** Colours. A missing one is read from the CSS custom property `--season-snow`, `--season-snow-edge` or `--season-glow`. */
  tokens?: Partial<Tokens>
  /** `'page'` fills the viewport; `'band'` keeps the effect in a strip of `bandHeight` px at the top of the page, fading in and out. Default `'page'`. */
  area?: 'page' | 'band'
  /** Height of the band in CSS px. Default 240. */
  bandHeight?: number
  /** A CSS selector: the band starts at the top of this element instead of the top of the page. */
  bandAnchor?: string
  /** Heading piles at Christmas. Default true. Off in a band, which does not cover the headings. */
  piles?: boolean
  /**
   * A click or tap on a flake melts it, and a new one falls in its place; selecting a heading's text melts its pile. `'hover'` also
   * melts the flakes the pointer passes over and the piles under it (a fine pointer only). `true` is `'click'`, `false` turns melting off.
   */
  melt?: boolean | 'click' | 'hover'
  /** Where the heading piles are kept, so a reload does not clear them: this tab (`'session'`, the default), the browser (`'local'`), or nowhere (`false`). A pile older than a day is dropped. */
  keepPiles?: false | KeepMode
  /** Which elements the snow piles on. Default `main h1, main h2`. */
  pileSelector?: string
  /** A CSS selector: each match gets a roof of snow on its top edge, following its rounded corners, with a few icicles; chunks fall from it too. Christmas only. Default: none. */
  roofs?: string
  /** The date to resolve the season for. Default now. */
  date?: Date
  /** Called whenever the level or the mute changes. */
  onChange?: (state: SeasonFxState) => void
  /** Replaces the dynamic import of tsParticles. For tests. */
  loadEngine?: () => Promise<Engine>
}

export interface SeasonFxState {
  /** What a slider shows: 0 while muted by turning it to 0. */
  intensity: number
  muted: boolean
}

export interface SeasonFx {
  readonly intensity: number
  readonly muted: boolean
  /** The season running now, or null. */
  readonly season: Season | null
  /** The live tsParticles container, for diagnostics. */
  readonly container: Container | undefined
  /**
   * Sets the level live: flakes are added to or removed from the running container, with no restart and no reseed. Above 0 it also
   * unmutes; 0 counts as muted and keeps the last non-zero level for the next unmute. Persisted.
   */
  setIntensity(value: number): void
  /** Muting fades the effect out over 0.8 s; unmuting re-creates it at the remembered level and fades it in. Persisted. */
  setMuted(muted: boolean): void
  /** Changes options; look options restart the effect in place, `tokens` recolours it keeping the flakes where they are. */
  setOptions(next: Omit<SeasonFxOptions, 'storageKey' | 'onChange' | 'loadEngine' | 'intensity' | 'muted'>): void
  /** Re-reads the CSS tokens. Theme changes on `<html>` (class, style, data-theme) and the system scheme call this themselves. */
  refreshTokens(): void
  destroy(): void
}

const TOKEN_VARS: Record<keyof Tokens, string> = { snow: '--season-snow', snowRim: '--season-snow-rim', snowEdge: '--season-snow-edge', glow: '--season-glow' }
const TOKEN_FALLBACK = { snow: '#e2e8f0', snowRim: '', snowEdge: 'rgba(15, 23, 42, 0.35)', glow: 'rgba(249, 115, 22, 0.25)' }
const BAND_HEIGHT = 240
// Transparent at the top and over the last fifth, so flakes ease in and are gone before the text below.
const BAND_MASK = 'linear-gradient(to bottom, transparent, #000 12%, #000 80%, transparent)'

type Resolved = { snow: string[]; snowRim: string[]; snowEdge: string; glow: string }
// A CSS value is one colour or a comma-separated list; commas inside rgb( ) or hsl( ) do not split it.
const colours = (value: string | string[] | undefined): string[] =>
  (Array.isArray(value) ? value : (value ?? '').split(/,(?![^(]*\))/)).map((c) => c.trim()).filter(Boolean)
const DEFAULT_SELECTOR = 'main h1, main h2'
const THEME_ATTRS = ['class', 'style', 'data-theme', 'data-color-mode']

type Layer = { host: HTMLElement; canvasHost: HTMLElement; glow?: HTMLElement; container?: Container; caps?: Caps; season: Season; wide: boolean; pace?: number; stopMorph?: () => void }
type Stored = { intensity?: number; level?: number; muted?: boolean }

let engine: Promise<Engine> | undefined
// Loaded once, and only when a season is running: the engine is a separate chunk.
const defaultEngine = (): Promise<Engine> =>
  (engine ??= Promise.all([import('@tsparticles/engine'), import('@tsparticles/slim'), import('@tsparticles/updater-roll')]).then(async ([{ tsParticles }, { loadSlim }, { loadRollUpdater }]) => {
    await loadSlim(tsParticles)
    await loadRollUpdater(tsParticles)
    return tsParticles as unknown as Engine
  }))

export const createSeasonFx = (input: SeasonFxOptions = {}): SeasonFx => {
  let options = { density: 1, size: 1, speed: 1, cursor: true, piles: true, melt: true, keepPiles: 'session' as false | KeepMode, pileSelector: DEFAULT_SELECTOR, urlOverride: true, ...input }
  const storageKey = input.storageKey ?? 'seasonFx'
  const loadEngine = input.loadEngine ?? defaultEngine

  const clamp = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_INTENSITY)
  // An old build stored the string 'off' for its boolean switch: that reads as muted at the default level.
  const read = (): Stored => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw === 'off') return { muted: true }
      return raw ? (JSON.parse(raw) as Stored) : {}
    } catch {
      return {}
    }
  }
  const stored = read()
  let muted = input.muted ?? stored.muted === true
  let intensity = clamp(input.intensity ?? stored.intensity ?? DEFAULT_INTENSITY)
  // The last non-zero level, what unmuting returns to.
  let level = intensity > 0 ? intensity : clamp(stored.level ?? DEFAULT_INTENSITY) || DEFAULT_INTENSITY
  if (intensity === 0) muted = true
  const running = () => !muted && intensity > 0

  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

  const resolveTokens = (): Resolved => {
    const style = getComputedStyle(document.documentElement)
    const pick = (key: keyof Tokens) => options.tokens?.[key] || style.getPropertyValue(TOKEN_VARS[key]).trim() || TOKEN_FALLBACK[key]
    return { snow: colours(pick('snow')), snowRim: colours(pick('snowRim')), snowEdge: String(pick('snowEdge')), glow: String(pick('glow')) }
  }
  let tokens = resolveTokens()

  const resolveSeason = (): Season | null => {
    const url = options.urlOverride ? seasonOverride(location.search) : null
    return activeSeason(options.date ?? new Date(), options.season ?? url)
  }

  let run = 0
  let current: Layer | undefined
  const fading = new Set<Layer>()
  let gate: HoverGate | undefined
  // Where the last running field's flakes were, until the next one is built and picks them up.
  let carry: Spot[] | undefined

  const applyHover = () => setHover(current?.container, options.cursor && Boolean(gate?.allowed()))
  const syncPause = () => (document.hidden ? current?.container?.pause() : current?.container?.play())

  const destroyLayer = (layer: Layer) => {
    fading.delete(layer)
    layer.stopMorph?.()
    layer.container?.destroy()
    layer.container = undefined
    layer.host.remove()
  }

  const dismiss = (layer: Layer, fade: boolean) => {
    layer.caps?.stop(fade)
    if (!fade) return destroyLayer(layer)
    fading.add(layer)
    layer.host.style.opacity = '0'
    setTimeout(() => destroyLayer(layer), FADE_MS)
  }

  const inBand = () => options.area === 'band'
  const bandHeight = () => Math.max(1, options.bandHeight ?? BAND_HEIGHT)
  // A band holds only the share of the flakes a full page would, so its density matches the page's.
  const countFactor = () => countScale(options.density, intensity) * (inBand() ? Math.min(1, bandHeight() / window.innerHeight) : 1)

  const makeHost = (season: Season, fade: boolean) => {
    const host = document.createElement('div')
    host.setAttribute('aria-hidden', 'true')
    host.dataset.seasonFx = season
    // z -1: over the page background only, so content and sheets draw over the flakes. The transition is always on, so a layer made
    // without a fade-in (a restart) still fades out when it is switched off.
    // shortcut: a band is placed once, so a layout shift above its anchor leaves it behind until the next restart.
    const top = options.bandAnchor ? (document.querySelector(options.bandAnchor)?.getBoundingClientRect().top ?? 0) + window.scrollY : 0
    const place = inBand()
      ? `position:absolute;left:0;right:0;top:${top}px;height:${bandHeight()}px;overflow:hidden;-webkit-mask-image:${BAND_MASK};mask-image:${BAND_MASK}`
      : 'position:fixed;inset:0'
    host.style.cssText = `${place};z-index:-1;pointer-events:none;opacity:${fade ? 0 : 1};transition:opacity ${FADE_MS}ms ease`
    document.body.append(host)
    if (fade) {
      void host.offsetWidth
      host.style.opacity = '1'
    }
    return host
  }

  const glowOf = (color: string) => {
    const glow = document.createElement('div')
    glow.style.cssText = `position:absolute;inset:auto 0 0;height:20vh;background:linear-gradient(to top,${color},transparent)`
    return glow
  }

  // Each season's images are a chunk of their own: a page only downloads the season it is in.
  const imagesFor = async (season: Season) =>
    season === 'christmas' ? (await import('./glyphs.js')).flakeSources(tokens.snow, tokens.snowRim) : (await import('./art.js')).artSources(season)

  const optionsFor = async (layer: Layer): Promise<ISourceOptions> => {
    const images = await imagesFor(layer.season)
    layer.pace = paceScale(intensity)
    return buildOptions({
      season: layer.season,
      wide: layer.wide,
      images,
      density: countFactor(),
      size: options.size,
      speed: options.speed * layer.pace,
      cursor: options.cursor,
      hover: Boolean(gate?.allowed())
    })
  }

  const mount = async (season: Season, mine: number, fade: boolean) => {
    const tsParticles = await loadEngine()
    if (mine !== run) return
    const canvasHost = document.createElement('div')
    canvasHost.style.cssText = 'position:absolute;inset:0'
    const layer: Layer = { host: makeHost(season, fade), canvasHost, season, wide: window.innerWidth >= WIDE_FROM }
    if (season === 'halloween') layer.host.append((layer.glow = glowOf(tokens.glow)))
    layer.host.append(canvasHost)
    gate ??= createHoverGate(applyHover)
    const container = await tsParticles.load({ element: canvasHost, options: await optionsFor(layer) })
    // Awaited before the staleness check below, so a switch made meanwhile cannot leave piles behind.
    const rest = season === 'christmas' ? undefined : (await import('./art.js')).restSources(season)
    if (mine !== run || !container) {
      container?.destroy()
      layer.host.remove()
      return
    }
    layer.container = container
    current = layer
    syncPause()
    if (carry) layer.stopMorph = carryOver(container, carry, FADE_MS)
    carry = undefined
    // The level may have moved while the engine was loading.
    adjust()
    repace()
    if (options.piles && (options.pileSelector || options.roofs) && !inBand()) {
      try {
        layer.caps = startCaps(() => layer.container, options.pileSelector, tokens.snowEdge, () => gate!.busy(), () => intensity / DEFAULT_INTENSITY, meltMs, options.keepPiles ? { mode: options.keepPiles, season } : undefined, rest, options.roofs)
      } catch (error) {
        console.warn('snow-seasons: heading piles failed to start', error)
      }
    }
  }

  // Brings the running container to the particle count the current level asks for, by adding flakes at the top or removing some.
  // It compares against what is there, so any sequence of level changes ends at the right count.
  const adjust = () => {
    const layer = current
    const container = layer?.container
    if (!layer || !container) return
    const want = groupCounts(layer.season, layer.wide, countFactor())
    // A flake that was just destroyed stays in the list until the engine's next frame.
    const alive = container.particles.filter((p) => !p.destroyed)
    const near = alive.filter((p) => p.group === 'near').length
    const have = { near, far: alive.length - near }
    for (const [name, group] of [['far', undefined], ['near', 'near']] as const) {
      for (let i = have[name]; i < want[name]; i++) {
        // Without the group's own options a new near flake would be born with the far ones' size, opacity and speed.
        container.particles.addParticle({ x: Math.random() * container.canvas.size.width, y: 0 }, group && container.actualOptions.particles.groups[group], group)
      }
      if (have[name] > want[name]) container.particles.removeQuantity(have[name] - want[name], group)
    }
  }

  // A level change moves the fall speed live: the options that new flakes are born from, and the flakes already falling.
  const repace = () => {
    const layer = current
    const container = layer?.container
    if (!layer?.pace || !container) return
    const ratio = paceScale(intensity) / layer.pace
    if (ratio === 1) return
    layer.pace *= ratio
    const { move, groups } = container.actualOptions.particles
    for (const target of [move, groups.near?.move]) {
      if (target) target.speed = typeof target.speed === 'number' ? target.speed * ratio : { min: target.speed.min * ratio, max: target.speed.max * ratio }
    }
    for (const p of container.particles.filter((q) => !q.destroyed)) p.retina.moveSpeed *= ratio
  }

  // Reconciles the screen with the wanted state. Every call supersedes the ones before it, including a load still in flight.
  const sync = (fade: boolean) => {
    const mine = ++run
    const season = running() && !reducedQuery.matches ? resolveSeason() : null
    // A rebuild before the last one has loaded keeps the spots it already has.
    if (!season) carry = undefined
    else if (current?.container) carry = snapshot(current.container)
    if (current) dismiss(current, fade && !reducedQuery.matches)
    current = undefined
    if (season) void mount(season, mine, fade && !reducedQuery.matches)
  }

  // Recolours in place: the glyph colour is baked into each flake at creation, so the container is rebuilt and the flakes put back where they were.
  const recolour = async () => {
    const layer = current
    if (!layer?.container) return
    layer.caps?.setEdge(tokens.snowEdge)
    if (layer.glow) layer.glow.style.background = `linear-gradient(to top,${tokens.glow},transparent)`
    if (layer.season !== 'christmas') return
    const mine = run
    const spots = layer.container.particles.filter(() => true).map((p) => ({ x: p.position.x, y: p.position.y }))
    layer.container.destroy()
    layer.container = undefined
    const next = await (await loadEngine()).load({ element: layer.canvasHost, options: await optionsFor(layer) })
    if (mine !== run || !next) return next?.destroy()
    next.particles.filter(() => true).forEach((p, i) => spots[i] && Object.assign(p.position, spots[i]))
    layer.container = next
    applyHover()
    syncPause()
  }

  const refreshTokens = () => {
    const next = resolveTokens()
    if (JSON.stringify(next) === JSON.stringify(tokens)) return
    tokens = next
    void recolour()
  }

  const watchTheme = new MutationObserver(refreshTokens)
  watchTheme.observe(document.documentElement, { attributes: true, attributeFilter: THEME_ATTRS })
  const onReduced = () => sync(false)
  reducedQuery.addEventListener('change', onReduced)
  darkQuery.addEventListener('change', refreshTokens)
  document.addEventListener('visibilitychange', syncPause)
  const meltMs = () => (reducedQuery.matches ? 0 : MELT_MS)
  const stopMelt = startMelt(() => current?.container, () => options.melt !== false, meltMs, adjust, {
    on: () => options.melt === 'hover',
    also: (x, y) => current?.caps?.meltAt(x, y)
  })

  // A change of level or mute: remembered, reported, then shown. Crossing between running and not fades; a level change inside running is live.
  const commit = (wasRunning: boolean) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ intensity, level, muted }))
    } catch {
      // Storage can be blocked; the level still works for this page.
    }
    options.onChange?.({ intensity, muted })
    if (wasRunning !== running()) sync(true)
    else {
      adjust()
      repace()
    }
  }

  sync(true)

  return {
    get intensity() {
      return intensity
    },
    get muted() {
      return muted
    },
    get season() {
      return current?.season ?? null
    },
    get container() {
      return current?.container
    },
    setIntensity(value) {
      const next = clamp(value)
      if (next === intensity && muted === (next === 0)) return
      const wasRunning = running()
      intensity = next
      if (next > 0) level = next
      muted = next === 0
      commit(wasRunning)
    },
    setMuted(next) {
      if (next === muted) return
      const wasRunning = running()
      muted = next
      if (!next && intensity === 0) intensity = level
      commit(wasRunning)
    },
    setOptions(next) {
      const before = options
      options = { ...options, ...next }
      if (next.tokens) refreshTokens()
      const looks = ['season', 'urlOverride', 'date', 'density', 'size', 'speed', 'cursor', 'piles', 'keepPiles', 'pileSelector', 'roofs', 'area', 'bandHeight', 'bandAnchor'] as const
      // A new season cross-fades from the old one; any other look change swaps at once. Both keep the flakes where they were.
      if (looks.some((k) => before[k] !== options[k])) sync(resolveSeason() !== current?.season)
    },
    refreshTokens,
    destroy() {
      run++
      if (current) destroyLayer(current)
      current = undefined
      fading.forEach(destroyLayer)
      gate?.stop()
      watchTheme.disconnect()
      reducedQuery.removeEventListener('change', onReduced)
      darkQuery.removeEventListener('change', refreshTokens)
      document.removeEventListener('visibilitychange', syncPause)
      stopMelt()
    }
  }
}
