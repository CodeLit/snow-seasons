import type { Container, ISourceOptions } from '@tsparticles/engine'
import { startBalls } from './balls.js'
import { FADE_MS, startCaps, type Caps } from './caps.js'
import { loadFlip } from './flip.js'
import type { FlakeKind } from './glyphs.js'
import { hangGarland, type Garland } from './garland.js'
import { lightSnow, pageBehind, pileOf } from './page.js'
import { createHoverGate, setHover, type HoverGate } from './hoverGate.js'
import { MELT_MS, meltTriggers, startMelt, type MeltOption, type MeltTrigger } from './melt.js'
import type { KeepMode } from './keep.js'
import type { PileMax } from './pile.js'
import { carryOver, snapshot, type Spot } from './morph.js'
import { DEFAULT_INTENSITY, DEFAULT_Z_INDEX, WIDE_FROM, buildOptions, countScale, groupCounts, paceScale, type Tokens, type Tuning } from './looks.js'
import { activeSeason, allowedSeasons, seasonOverride, type Season, type SeasonList, type SeasonOverride } from './season.js'

/** The slice of the tsParticles engine the controller uses; a test passes a fake one. */
export interface Engine {
  load(args: { element: HTMLElement; options: ISourceOptions }): Promise<Container | undefined>
}

export interface SeasonFxOptions extends Partial<Tuning> {
  /** Forces a season, or `'off'`. Default: the season of today's date. */
  season?: SeasonOverride
  /** The seasons that may start by date: `['christmas']` runs only those, `{ except: ['halloween'] }` all but those. A forced `season` and the URL override still win. Default all five; `[]` means none by date. */
  seasons?: SeasonList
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
  /** `z-index` of the flake layer. Default 40: over the page's content, whatever opaque backgrounds it has. It never takes the pointer. */
  zIndex?: number
  /**
   * A string of lights along the top edge at Christmas. `true` hangs it on the page, a CSS selector inside that element (a header, a top
   * bar), `false` leaves it out. It goes with mute, the season and reduced motion, and its colours are `--season-garland-wire`, `-red`,
   * `-gold`, `-pine` and `-brand`. Default true.
   */
  garland?: boolean | string
  /** Heading piles at Christmas. Default true. Off in a band, which does not cover the headings. */
  piles?: boolean
  /**
   * What melts snow, from `'click'` (a click or tap on a flake; a new one falls in its place), `'hover'` (the flakes and piles a fine
   * pointer passes over) and `'select'` (selecting a heading's text melts its pile). An array picks exactly those. `true` and `'click'`
   * are `['click', 'select']`, `'hover'` is all three, `false` turns melting off.
   */
  melt?: MeltOption
  /** Pressing on snow and dragging scoops a snowball out of the pile; letting go throws it. Christmas piles only, with `piles` on. Default false: a press on snow keeps its usual meaning until a site opts in. */
  snowballs?: boolean
  /** Where the heading piles are kept, so a reload does not clear them: this tab (`'session'`, the default), the browser (`'local'`), or nowhere (`false`). A pile older than a day is dropped. */
  keepPiles?: false | KeepMode
  /** Which elements the snow piles on. Default `main h1, main h2`. */
  pileSelector?: string
  /** How high a heading's pile can get, in CSS px, or `'infinite'` to let it rise as high as its element is tall, up to the top of the viewport. A roof holds the same amount more. `0` leaves the headings bare (the roofs keep their own default). Default 4. */
  pileMax?: PileMax
  /** The shapes of the Christmas flakes: `'round'`, `'simple'`, `'lace'` (the six hollow outlines, or one of them as `'lace-1'` to `'lace-6'`), or a list of these. Default `'mixed'`, every shape. */
  flakes?: FlakeKind | FlakeKind[]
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
  /** The season the date, the options and the URL ask for, even while muted; null when none is due or reduced motion is on. A control shows itself when this is set. */
  readonly scheduled: Season | null
  /** The live tsParticles container, for diagnostics. */
  readonly container: Container | undefined
  /**
   * Sets the level live: flakes are added to or removed from the running container, with no restart and no reseed. Above 0 it also
   * unmutes; 0 counts as muted and keeps the last non-zero level for the next unmute. Persisted.
   */
  setIntensity(value: number): void
  /** Muting fades the effect out over 0.8 s; unmuting re-creates it at the remembered level and fades it in. Persisted. */
  setMuted(muted: boolean): void
  /** Calls `listener` after every change of level, mute, season or options. Returns the function that stops it. */
  on(listener: (state: SeasonFxState) => void): () => void
  /** Changes options; look options restart the effect in place, `tokens` recolours it keeping the flakes where they are. */
  setOptions(next: Omit<SeasonFxOptions, 'storageKey' | 'onChange' | 'loadEngine' | 'intensity' | 'muted'>): void
  /** Re-reads the CSS tokens. Theme changes on `<html>` (class, style, data-theme) and the system scheme call this themselves. */
  refreshTokens(): void
  destroy(): void
}

const TOKEN_VARS: Record<keyof Tokens, string> = { snow: '--season-snow', snowRim: '--season-snow-rim', snowEdge: '--season-snow-edge', glow: '--season-glow', bat: '--season-bat', pumpkin: '--season-pumpkin', pumpkinFace: '--season-pumpkin-face', dusk: '--season-dusk' }
const TOKEN_FALLBACK = { snow: '#f8fafc', snowRim: '', glow: 'rgba(249, 115, 22, 0.25)' }
const SPOOKY_FALLBACK = {
  light: { bat: '#3b1d5e', pumpkin: '#ea580c', pumpkinFace: '#431407', dusk: 'rgba(88, 28, 135, 0.08)' },
  dark: { bat: '#a78bfa', pumpkin: '#fb923c', pumpkinFace: '#fef08a', dusk: 'rgba(76, 29, 149, 0.18)' }
}
const BAND_HEIGHT = 240
// Transparent at the top and over the last fifth, so flakes ease in and are gone before the text below.
const BAND_MASK = 'linear-gradient(to bottom, transparent, #000 12%, #000 80%, transparent)'

type Resolved = { snow: string[]; snowRim: string[]; snowEdge: string; pile: string; glow: string; light: boolean } & Pick<Tokens, 'bat' | 'pumpkin' | 'pumpkinFace' | 'dusk'>
// A CSS value is one colour or a comma-separated list; commas inside rgb( ) or hsl( ) do not split it.
const colours = (value: string | string[] | undefined): string[] =>
  (Array.isArray(value) ? value : (value ?? '').split(/,(?![^(]*\))/)).map((c) => c.trim()).filter(Boolean)
const DEFAULT_SELECTOR = 'main h1, main h2'
// How often a visible layer is checked for flakes that stopped moving, and how many it compares.
const STALL_CHECK_MS = 2000
const STALL_SAMPLE = 5
const THEME_ATTRS = ['class', 'style', 'data-theme', 'data-color-mode']

type Layer = { host: HTMLElement; canvasHost: HTMLElement; sky?: HTMLElement; container?: Container; caps?: Caps; season: Season; wide: boolean; pace?: number; stopMorph?: () => void }
type Stored = { intensity?: number; level?: number; muted?: boolean }

let engine: Promise<Engine> | undefined
// Loaded once, and only when a season is running: the engine is a separate chunk, requested at once so the snow starts with the page.
const defaultEngine = (): Promise<Engine> =>
  (engine ??= Promise.all([import('@tsparticles/engine'), import('@tsparticles/slim'), import('@tsparticles/updater-roll'), import('./spooky.js')]).then(async ([{ tsParticles }, { loadSlim }, { loadRollUpdater }, { loadSpooky }]) => {
    await loadSlim(tsParticles)
    await loadRollUpdater(tsParticles)
    await loadFlip(tsParticles)
    await loadSpooky(tsParticles)
    return tsParticles as unknown as Engine
  }))

/** Fired on `document` with the new instance as `detail`, so a control placed before `createSeasonFx` runs still finds it. */
export const SEASON_FX_EVENT = 'season-fx'
let latest: SeasonFx | undefined
/** The newest instance that is not destroyed: what a `<season-controls>` attaches to when it is not given one. */
export const latestSeasonFx = (): SeasonFx | undefined => latest

export const createSeasonFx = (input: SeasonFxOptions = {}): SeasonFx => {
  let options = { density: 1, size: 1, speed: 1, cursor: true, piles: true, garland: true as boolean | string, melt: true, keepPiles: 'session' as false | KeepMode, pileSelector: DEFAULT_SELECTOR, urlOverride: true, zIndex: DEFAULT_Z_INDEX, ...input }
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
    const given = (key: keyof Tokens) => options.tokens?.[key] || style.getPropertyValue(TOKEN_VARS[key]).trim()
    const { light, back } = pageBehind()
    const pick = (key: 'snow' | 'snowRim' | 'glow') => given(key) || (key === 'snow' && light ? lightSnow(back) : TOKEN_FALLBACK[key])
    const snow = colours(pick('snow'))
    // The piles are the first flake colour (pale ice under the default blue); their edge is the same hue a little deeper, unless the page set one.
    const pile = pileOf(snow[0]!, Boolean(given('snow')))
    const spooky = (key: keyof typeof SPOOKY_FALLBACK.light) => String(given(key) || SPOOKY_FALLBACK[light ? 'light' : 'dark'][key])
    return { snow, snowRim: colours(pick('snowRim')), snowEdge: String(given('snowEdge') || pile.edge), pile: pile.body, glow: String(pick('glow')), light, bat: spooky('bat'), pumpkin: spooky('pumpkin'), pumpkinFace: spooky('pumpkinFace'), dusk: spooky('dusk') }
  }
  let tokens = resolveTokens()
  const snowLook = () => ({ colour: tokens.pile, light: tokens.light })

  const resolveSeason = (): Season | null => {
    const url = options.urlOverride ? seasonOverride(location.search) : null
    return activeSeason(options.date ?? new Date(), options.season ?? url, allowedSeasons(options.seasons))
  }

  let run = 0
  let current: Layer | undefined
  const fading = new Set<Layer>()
  let gate: HoverGate | undefined
  // Where the last running field's flakes were, until the next one is built and picks them up.
  let carry: Spot[] | undefined

  const applyHover = () => setHover(current?.container, options.cursor && Boolean(gate?.allowed()))
  const syncPause = () => (document.hidden ? current?.container?.pause() : current?.container?.play())

  // A loop that stopped drawing while the page is visible (seen in a real browser, not reproduced here) is started again; the engine's own visibility handler does the same with `play(true)`.
  let stallSeen: string | undefined
  const checkStall = () => {
    const container = current?.container
    if (!container || document.hidden) return (stallSeen = undefined)
    const now = container.particles.filter((p) => !p.destroyed).slice(0, STALL_SAMPLE).map((p) => `${p.position.x},${p.position.y}`).join(';')
    if (now && now === stallSeen) container.play(true)
    stallSeen = now
  }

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
    // The transition is always on, so a layer made without a fade-in (a restart) still fades out when it is switched off.
    // shortcut: a band is placed once, so a layout shift above its anchor leaves it behind until the next restart.
    const top = options.bandAnchor ? (document.querySelector(options.bandAnchor)?.getBoundingClientRect().top ?? 0) + window.scrollY : 0
    const place = inBand()
      ? `position:absolute;left:0;right:0;top:${top}px;height:${bandHeight()}px;overflow:hidden;-webkit-mask-image:${BAND_MASK};mask-image:${BAND_MASK}`
      : 'position:fixed;inset:0'
    host.style.cssText = `${place};z-index:${options.zIndex};pointer-events:none;opacity:${fade ? 0 : 1};transition:opacity ${FADE_MS}ms ease`
    document.body.append(host)
    if (fade) {
      void host.offsetWidth
      host.style.opacity = '1'
    }
    return host
  }

  // Halloween's evening: an orange glow rising from the bottom edge and a faint dusk falling from the top.
  const eveningSky = () => `linear-gradient(to top,${tokens.glow},transparent 30vh),linear-gradient(to bottom,${tokens.dusk},transparent 70%)`
  const eveningOf = () => {
    const sky = document.createElement('div')
    sky.dataset.seasonSky = ''
    sky.style.cssText = 'position:absolute;inset:0'
    sky.style.background = eveningSky()
    return sky
  }

  let garland: (Garland & { key: string }) | undefined
  const wanted = () => (running() && !reducedQuery.matches ? resolveSeason() : null)
  // Apart from the flake layer: it needs no engine, and it may hang inside the page's own element.
  const syncGarland = (season: Season | null, fade: boolean) => {
    const into = typeof options.garland === 'string' ? options.garland : undefined
    const key = season === 'christmas' && options.garland ? `${into}|${options.zIndex}` : undefined
    if (key === garland?.key) return
    garland?.remove(fade ? FADE_MS : 0)
    garland = undefined
    if (!key) return
    garland = { ...hangGarland(into, options.zIndex, tokens.light, fade ? FADE_MS : 0), key }
  }

  // Each season's images are a chunk of their own: a page only downloads the season it is in.
  const imagesFor = async (season: Season) =>
    season === 'christmas' ? (await import('./glyphs.js')).flakeSources(tokens.snow, tokens.snowRim, options.flakes) : (await import('./art.js')).artSources(season)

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
      hover: Boolean(gate?.allowed()),
      spooky: tokens
    })
  }

  const mount = async (season: Season, mine: number, fade: boolean) => {
    const tsParticles = await loadEngine()
    if (mine !== run) return
    const canvasHost = document.createElement('div')
    canvasHost.style.cssText = 'position:absolute;inset:0'
    const layer: Layer = { host: makeHost(season, fade), canvasHost, season, wide: window.innerWidth >= WIDE_FROM }
    if (season === 'halloween') layer.host.append((layer.sky = eveningOf()))
    layer.host.append(canvasHost)
    gate ??= createHoverGate(applyHover)
    const container = await tsParticles.load({ element: canvasHost, options: await optionsFor(layer) })
    // Awaited before the staleness check below, so a switch made meanwhile cannot leave piles behind.
    const rest = season === 'christmas' ? undefined : (await import('./art.js')).artSources(season)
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
    // `pileMax: 0` takes the drifts off the headings only: with no heading selector the roofs go on as before.
    const headings = options.pileMax === 0 ? '' : options.pileSelector
    if (options.piles && (headings || options.roofs) && !inBand()) {
      try {
        layer.caps = startCaps(() => layer.container, headings, tokens.snowEdge, () => gate!.busy(), () => intensity / DEFAULT_INTENSITY, meltMs, options.keepPiles ? { mode: options.keepPiles, season } : undefined, rest, options.roofs, () => melts('select'), options.pileMax)
        layer.caps.setLook(tokens.snowEdge, snowLook())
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
    for (const name of ['far', 'near', 'bat', 'pumpkin'] as const) {
      const group = name === 'far' ? undefined : name
      const have = alive.filter((p) => p.group === group).length
      for (let i = have; i < want[name]; i++) {
        // Without the group's own options a new near flake would be born with the far ones' size, opacity and speed.
        container.particles.addParticle({ x: Math.random() * container.canvas.size.width, y: 0 }, group && container.actualOptions.particles.groups[group], group)
      }
      if (have > want[name]) container.particles.removeQuantity(have - want[name], group)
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
    for (const target of [move, ...Object.values(groups).map((group) => group?.move)]) {
      if (target) target.speed = typeof target.speed === 'number' ? target.speed * ratio : { min: target.speed.min * ratio, max: target.speed.max * ratio }
    }
    for (const p of container.particles.filter((q) => !q.destroyed)) p.retina.moveSpeed *= ratio
  }

  // Reconciles the screen with the wanted state. Every call supersedes the ones before it, including a load still in flight.
  const sync = (fade: boolean) => {
    const mine = ++run
    const season = wanted()
    syncGarland(season, fade && !reducedQuery.matches)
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
    layer.caps?.setLook(tokens.snowEdge, snowLook())
    if (layer.sky) layer.sky.style.background = eveningSky()
    // Only the seasons whose pieces take their colours from the tokens.
    if (layer.season !== 'christmas' && layer.season !== 'halloween') return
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
    garland?.paint(tokens.light)
    void recolour()
  }

  const watchTheme = new MutationObserver(refreshTokens)
  watchTheme.observe(document.documentElement, { attributes: true, attributeFilter: THEME_ATTRS })
  const onReduced = () => {
    sync(false)
    tell()
  }
  reducedQuery.addEventListener('change', onReduced)
  darkQuery.addEventListener('change', refreshTokens)
  document.addEventListener('visibilitychange', syncPause)
  const stallTimer = setInterval(checkStall, STALL_CHECK_MS)
  const meltMs = () => (reducedQuery.matches ? 0 : MELT_MS)
  const melts = (trigger: MeltTrigger) => meltTriggers(options.melt).includes(trigger)
  const stopMelt = startMelt(() => current?.container, () => melts('click'), meltMs, adjust, {
    on: () => melts('hover'),
    also: (x, y) => current?.caps?.meltAt(x, y)
  })

  const stopBalls = startBalls(() => current?.caps, () => tokens.snowEdge, () => Boolean(options.snowballs && !reducedQuery.matches && current?.caps), () => options.zIndex)

  const listeners = new Set<(state: SeasonFxState) => void>()
  const tell = () => listeners.forEach((listener) => listener({ intensity, muted }))
  const notify = () => {
    options.onChange?.({ intensity, muted })
    tell()
  }

  // A change of level or mute: remembered, reported, then shown. Crossing between running and not fades; a level change inside running is live.
  const commit = (wasRunning: boolean) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ intensity, level, muted }))
    } catch {
      // Storage can be blocked; the level still works for this page.
    }
    notify()
    if (wasRunning !== running()) sync(true)
    else {
      adjust()
      repace()
    }
  }

  sync(true)

  const fx: SeasonFx = {
    get intensity() {
      return intensity
    },
    get muted() {
      return muted
    },
    get season() {
      return current?.season ?? null
    },
    get scheduled() {
      return reducedQuery.matches ? null : resolveSeason()
    },
    get container() {
      return current?.container
    },
    on(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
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
      // `tokens: undefined` is a change too: the colours go back to the page's CSS variables.
      if ('tokens' in next) refreshTokens()
      const looks = ['season', 'urlOverride', 'date', 'density', 'size', 'speed', 'cursor', 'piles', 'keepPiles', 'pileSelector', 'pileMax', 'roofs', 'area', 'bandHeight', 'bandAnchor', 'zIndex'] as const
      // A new season cross-fades from the old one; any other look change swaps at once. Both keep the flakes where they were.
      // The lists are compared by content: a framework hands over a new array on every render.
      if (looks.some((k) => before[k] !== options[k]) || JSON.stringify([before.seasons, before.flakes]) !== JSON.stringify([options.seasons, options.flakes])) sync(resolveSeason() !== current?.season)
      if (before.garland !== options.garland) syncGarland(wanted(), !reducedQuery.matches)
      tell()
    },
    refreshTokens,
    destroy() {
      if (latest === fx) latest = undefined
      listeners.clear()
      run++
      if (current) destroyLayer(current)
      current = undefined
      fading.forEach(destroyLayer)
      garland?.remove()
      gate?.stop()
      watchTheme.disconnect()
      reducedQuery.removeEventListener('change', onReduced)
      darkQuery.removeEventListener('change', refreshTokens)
      document.removeEventListener('visibilitychange', syncPause)
      clearInterval(stallTimer)
      stopMelt()
      stopBalls()
    }
  }
  latest = fx
  document.dispatchEvent(new CustomEvent(SEASON_FX_EVENT, { detail: fx }))
  return fx
}
