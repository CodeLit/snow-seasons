import type { Container, ISourceOptions } from '@tsparticles/engine'
import { FADE_MS, startCaps, type Caps } from './caps.js'
import { createHoverGate, setHover, type HoverGate } from './hoverGate.js'
import { WIDE_FROM, buildOptions, type Tokens, type Tuning } from './looks.js'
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
  /** Initial state. Default: the persisted switch, on when none is stored. */
  enabled?: boolean
  /** localStorage key of the persisted off switch. Default `seasonFx`. */
  storageKey?: string
  /** Colours. A missing one is read from the CSS custom property `--season-snow`, `--season-snow-edge` or `--season-glow`. */
  tokens?: Partial<Tokens>
  /** Heading piles at Christmas. Default true. */
  piles?: boolean
  /** Which elements the snow piles on. Default `main h1, main h2`. */
  pileSelector?: string
  /** The date to resolve the season for. Default now. */
  date?: Date
  /** Called with the new state whenever the on/off switch changes. */
  onChange?: (enabled: boolean) => void
  /** Replaces the dynamic import of tsParticles. For tests. */
  loadEngine?: () => Promise<Engine>
}

export interface SeasonFx {
  readonly enabled: boolean
  /** The season running now, or null. */
  readonly season: Season | null
  /** The live tsParticles container, for diagnostics. */
  readonly container: Container | undefined
  /** Persists the switch; off fades the effect out over 0.8 s, on re-creates it and fades in. */
  setEnabled(on: boolean): void
  /** Changes options; look options restart the effect in place, `tokens` recolours it keeping the flakes where they are. */
  setOptions(next: Omit<SeasonFxOptions, 'storageKey' | 'onChange' | 'loadEngine' | 'enabled'>): void
  /** Re-reads the CSS tokens. Theme changes on `<html>` (class, style, data-theme) and the system scheme call this themselves. */
  refreshTokens(): void
  destroy(): void
}

const TOKEN_VARS: Record<keyof Tokens, string> = { snow: '--season-snow', snowEdge: '--season-snow-edge', glow: '--season-glow' }
const TOKEN_FALLBACK: Tokens = { snow: '#e2e8f0', snowEdge: 'rgba(15, 23, 42, 0.35)', glow: 'rgba(249, 115, 22, 0.25)' }
const DEFAULT_SELECTOR = 'main h1, main h2'
const THEME_ATTRS = ['class', 'style', 'data-theme', 'data-color-mode']

type Layer = { host: HTMLElement; canvasHost: HTMLElement; glow?: HTMLElement; container?: Container; caps?: Caps; season: Season }

let engine: Promise<Engine> | undefined
// Loaded once, and only when a season is running: the engine is a separate chunk.
const defaultEngine = (): Promise<Engine> =>
  (engine ??= Promise.all([import('@tsparticles/engine'), import('@tsparticles/slim')]).then(async ([{ tsParticles }, { loadSlim }]) => {
    await loadSlim(tsParticles)
    return tsParticles as unknown as Engine
  }))

export const createSeasonFx = (input: SeasonFxOptions = {}): SeasonFx => {
  let options = { density: 1, size: 1, speed: 1, cursor: true, piles: true, pileSelector: DEFAULT_SELECTOR, urlOverride: true, ...input }
  const storageKey = input.storageKey ?? 'seasonFx'
  const loadEngine = input.loadEngine ?? defaultEngine

  const read = (): boolean => {
    try {
      return localStorage.getItem(storageKey) !== 'off'
    } catch {
      return true
    }
  }
  let enabled = input.enabled ?? read()

  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

  const resolveTokens = (): Tokens => {
    const style = getComputedStyle(document.documentElement)
    const pick = (key: keyof Tokens) => options.tokens?.[key] || style.getPropertyValue(TOKEN_VARS[key]).trim() || TOKEN_FALLBACK[key]
    return { snow: pick('snow'), snowEdge: pick('snowEdge'), glow: pick('glow') }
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

  const applyHover = () => setHover(current?.container, options.cursor && Boolean(gate?.allowed()))
  const syncPause = () => (document.hidden ? current?.container?.pause() : current?.container?.play())

  const destroyLayer = (layer: Layer) => {
    fading.delete(layer)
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

  const makeHost = (fade: boolean) => {
    const host = document.createElement('div')
    host.setAttribute('aria-hidden', 'true')
    // z -1: over the page background only, so content and sheets draw over the flakes. The transition is always on, so a layer made
    // without a fade-in (a restart) still fades out when it is switched off.
    host.style.cssText = `position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:${fade ? 0 : 1};transition:opacity ${FADE_MS}ms ease`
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

  const optionsFor = (season: Season): ISourceOptions =>
    buildOptions({
      season,
      wide: window.innerWidth >= WIDE_FROM,
      snow: tokens.snow,
      density: options.density,
      size: options.size,
      speed: options.speed,
      cursor: options.cursor,
      hover: Boolean(gate?.allowed())
    })

  const mount = async (season: Season, mine: number, fade: boolean) => {
    const tsParticles = await loadEngine()
    if (mine !== run) return
    const canvasHost = document.createElement('div')
    canvasHost.style.cssText = 'position:absolute;inset:0'
    const layer: Layer = { host: makeHost(fade), canvasHost, season }
    if (season === 'halloween') layer.host.append((layer.glow = glowOf(tokens.glow)))
    layer.host.append(canvasHost)
    gate ??= createHoverGate(applyHover)
    const container = await tsParticles.load({ element: canvasHost, options: optionsFor(season) })
    if (mine !== run || !container) {
      container?.destroy()
      layer.host.remove()
      return
    }
    layer.container = container
    current = layer
    syncPause()
    if (season === 'christmas' && options.piles && options.pileSelector) {
      try {
        layer.caps = startCaps(() => layer.container, options.pileSelector, tokens.snowEdge, () => gate!.busy())
      } catch (error) {
        console.warn('season-fx: heading piles failed to start', error)
      }
    }
  }

  // Reconciles the screen with the wanted state. Every call supersedes the ones before it, including a load still in flight.
  const sync = (fade: boolean) => {
    const mine = ++run
    if (current) dismiss(current, fade && !reducedQuery.matches)
    current = undefined
    const season = enabled && !reducedQuery.matches ? resolveSeason() : null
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
    const next = await (await loadEngine()).load({ element: layer.canvasHost, options: optionsFor(layer.season) })
    if (mine !== run || !next) return next?.destroy()
    next.particles.filter(() => true).forEach((p, i) => spots[i] && Object.assign(p.position, spots[i]))
    layer.container = next
    applyHover()
    syncPause()
  }

  const refreshTokens = () => {
    const next = resolveTokens()
    if (next.snow === tokens.snow && next.snowEdge === tokens.snowEdge && next.glow === tokens.glow) return
    tokens = next
    void recolour()
  }

  const watchTheme = new MutationObserver(refreshTokens)
  watchTheme.observe(document.documentElement, { attributes: true, attributeFilter: THEME_ATTRS })
  const onReduced = () => sync(false)
  reducedQuery.addEventListener('change', onReduced)
  darkQuery.addEventListener('change', refreshTokens)
  document.addEventListener('visibilitychange', syncPause)

  sync(true)

  return {
    get enabled() {
      return enabled
    },
    get season() {
      return current?.season ?? null
    },
    get container() {
      return current?.container
    },
    setEnabled(on) {
      if (on === enabled) return
      enabled = on
      try {
        if (on) localStorage.removeItem(storageKey)
        else localStorage.setItem(storageKey, 'off')
      } catch {
        // Storage can be blocked; the switch still works for this page.
      }
      options.onChange?.(on)
      sync(true)
    },
    setOptions(next) {
      const before = options
      options = { ...options, ...next }
      if (next.tokens) refreshTokens()
      const looks = ['season', 'urlOverride', 'date', 'density', 'size', 'speed', 'cursor', 'piles', 'pileSelector'] as const
      if (looks.some((k) => before[k] !== options[k])) sync(false)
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
    }
  }
}
