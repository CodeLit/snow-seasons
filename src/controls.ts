import { SEASON_FX_EVENT, latestSeasonFx, type SeasonFx } from './controller.js'
import { ICONS } from './icons.js'
import { languageOf } from './lang.js'
import { isLightBehind } from './page.js'
import type { Season } from './season.js'

export const CONTROLS_TAG = 'season-controls'

// [the button's name, the slider's name]. A language without an entry reads English.
const LABELS = new Map<string, readonly [string, string]>([
  ['en', ['Seasonal effect', 'Amount']],
  ['ru', ['Сезонный эффект', 'Количество']],
  ['uk', ['Сезонний ефект', 'Кількість']],
  ['es', ['Efecto de temporada', 'Cantidad']],
  ['pt', ['Efeito sazonal', 'Quantidade']],
  ['de', ['Saisoneffekt', 'Menge']],
  ['fr', ['Effet de saison', 'Quantité']],
  ['it', ['Effetto stagionale', 'Quantità']],
  ['zh', ['季节特效', '数量']],
  ['ja', ['季節エフェクト', '量']],
  ['ko', ['계절 효과', '양']],
  ['kk', ['Маусымдық әсер', 'Мөлшері']],
  ['pl', ['Efekt sezonowy', 'Ilość']],
  ['tr', ['Mevsim efekti', 'Miktar']],
  ['hi', ['मौसमी प्रभाव', 'मात्रा']],
  ['id', ['Efek musiman', 'Jumlah']]
])

const SVG = 'http://www.w3.org/2000/svg'
// One axis with a V branch near both ends; the flake is three of them turned by 60 degrees.
const SNOWFLAKE = 'M12 2.5v19M9.5 5 12 7.5 14.5 5M9.5 19 12 16.5 14.5 19'
const SNOWFLAKE_TURNS = [0, 60, 120]
const SPARKLE = 'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z'
const SHAPES: Record<Season, readonly string[]> = { christmas: [SNOWFLAKE], halloween: ICONS.bat, valentine: ICONS.heart, easter: ICONS.flower, carnaval: [SPARKLE] }

const STYLE = `
:host { display: inline-block; position: relative; }
:host([hidden]) { display: none; }
.box { --bg: #fff; --fg: #334155; --edge: #cbd5e1; }
.box[data-tone='dark'] { --bg: #1e293b; --fg: #e2e8f0; --edge: #475569; }
button { all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; flex: none; cursor: pointer; color: var(--season-controls-color, currentColor); }
button:focus-visible, input:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
button[aria-pressed='false'] { opacity: 0.6; }
svg { width: 24px; height: 24px; }
.stroke { fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.fill { fill: currentColor; }
.strike { stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.panel { display: none; position: absolute; top: 100%; left: 0; z-index: 1; box-sizing: border-box; width: 180px; height: 46px; align-items: center; gap: 4px; padding: 0 12px; border-radius: 8px; color: var(--season-controls-panel-color, var(--fg)); background: var(--season-controls-panel-bg, var(--bg)); border: 1px solid var(--season-controls-border, var(--edge)); box-shadow: 0 4px 16px rgba(15, 23, 42, 0.18); }
.panel.open { display: flex; }
.panel.end { left: auto; right: 0; }
.panel.up { top: auto; bottom: 100%; }
.panel.layer { position: fixed; inset: auto; margin: 0; overflow: visible; }
.panel button { color: inherit; }
.mute { display: none; margin-left: -12px; }
@media (hover: none) { .mute { display: flex; } }
input { flex: 1; min-width: 0; min-height: 44px; margin: 0; accent-color: var(--season-controls-accent, #94a3b8); cursor: pointer; }`

const make = <T extends HTMLElement>(node: T, props: Partial<T>): T => Object.assign(node, props)

// Built with DOM calls, not innerHTML: a page under `require-trusted-types-for 'script'` rejects a string assigned to it.
const icon = (season: Season, struck: boolean) => {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const stroked = season === 'christmas'
  for (const d of SHAPES[season]) {
    for (const turn of stroked ? SNOWFLAKE_TURNS : [0]) {
      const path = document.createElementNS(SVG, 'path')
      path.setAttribute('d', d)
      path.setAttribute('class', stroked ? 'stroke' : 'fill')
      if (turn) path.setAttribute('transform', `rotate(${turn} 12 12)`)
      svg.append(path)
    }
  }
  if (struck) {
    const line = document.createElementNS(SVG, 'path')
    line.setAttribute('d', stroked ? 'M4 4l16 16' : 'M4 20L20 4')
    line.setAttribute('class', 'strike')
    svg.append(line)
  }
  return svg
}

/**
 * Registers `<season-controls>`: a button that switches the running effect off and on, and a slider for how much of it, like a volume
 * control. It attaches to the newest `createSeasonFx` instance (or the one set as `el.fx`) and shows only while a season is due. The level
 * and the mute are the instance's, so they are stored under its `storageKey`. Colours: `--season-controls-color` (the button, default the
 * page text), `-panel-bg`, `-panel-color`, `-border` and `-accent`; the panel follows the background behind it, light or dark.
 * With a mouse the slider opens on hover or keyboard focus and the button mutes; on a touch screen the button opens the panel, which
 * carries its own mute button. The labels follow `<html lang>` like the credit. Safe to call twice and a no-op where there is no DOM.
 */
export const defineSeasonControls = (tag: string = CONTROLS_TAG): void => {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return
  customElements.define(
    tag,
    class extends HTMLElement {
      private target?: SeasonFx
      private stop?: () => void
      private open = false
      private look = ''
      private touch = false
      private placed = false
      // The top layer puts the panel over any z-index or stacking context of the page; browsers without the Popover API keep it in the flow of the box.
      private layered = typeof HTMLElement.prototype.showPopover === 'function'
      private watcher = new MutationObserver(() => this.render())
      private box = make(document.createElement('div'), { className: 'box' })
      private toggle = make(document.createElement('button'), { type: 'button' })
      private panel = make(document.createElement('div'), { className: 'panel' })
      private mute = make(document.createElement('button'), { type: 'button', className: 'mute' })
      private slider = make(document.createElement('input'), { type: 'range', min: '0', max: '1', step: '0.01' })
      private replace = () => this.place()
      // Safari on a phone moves no focus when bare page is tapped, so focusout cannot be the way a tap outside closes the panel.
      private away = (event: Event) => !event.composedPath().includes(this) && this.show(false)
      private onEvent = (event: Event) => {
        if (!this.target) this.attach((event as CustomEvent<SeasonFx>).detail)
      }

      /** The effect this control drives: the newest instance unless one is set. */
      get fx(): SeasonFx | undefined {
        return this.target
      }
      set fx(next: SeasonFx | undefined) {
        this.attach(next)
      }

      connectedCallback() {
        if (!this.shadowRoot) this.build()
        this.touch = matchMedia('(hover: none)').matches
        document.addEventListener(SEASON_FX_EVENT, this.onEvent)
        this.watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
        this.attach(this.target ?? latestSeasonFx())
      }

      disconnectedCallback() {
        document.removeEventListener(SEASON_FX_EVENT, this.onEvent)
        this.watcher.disconnect()
        window.removeEventListener('scroll', this.replace, true)
        window.removeEventListener('resize', this.replace)
        window.removeEventListener('pointerdown', this.away, true)
        this.placed = false
        this.stop?.()
        this.stop = undefined
      }

      private build() {
        const style = make(document.createElement('style'), { textContent: STYLE })
        this.panel.append(this.mute, this.slider)
        if (this.layered) {
          this.panel.popover = 'manual'
          this.panel.classList.add('layer')
        }
        this.box.append(this.toggle, this.panel)
        this.attachShadow({ mode: 'open' }).append(style, this.box)
        this.toggle.addEventListener('click', () => (this.touch ? this.show(!this.open) : this.target?.setMuted(!this.target.muted)))
        this.mute.addEventListener('click', () => this.target?.setMuted(!this.target.muted))
        this.slider.addEventListener('input', () => this.target?.setIntensity(Number(this.slider.value)))
        this.box.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.show(true))
        this.box.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.show(false))
        this.box.addEventListener('focusin', () => this.toggle.matches(':focus-visible') && this.show(true))
        // A null target is not a move out: Safari reports none when a button is tapped while the slider has focus, and closing then hides the button before its click.
        this.box.addEventListener('focusout', (e) => e.relatedTarget && !this.box.contains(e.relatedTarget as Node) && this.show(false))
        this.box.addEventListener('keydown', (e) => {
          if (e.key !== 'Escape') return
          this.show(false)
          this.toggle.focus()
        })
      }

      private attach(next: SeasonFx | undefined) {
        this.stop?.()
        this.target = next
        this.stop = next?.on(() => this.render())
        this.render()
      }

      private show(open: boolean) {
        if (open === this.open) return
        this.open = open
        this.render()
      }

      // Opens toward the side and the direction with room, so it never runs off the screen on a phone, and clear of bars pinned to the viewport.
      // Both are chosen before the panel is shown: an overflowing panel would widen the layout viewport of a phone and fool the measurement.
      private place() {
        const { left, right, top, bottom } = this.getBoundingClientRect()
        const { width, height } = getComputedStyle(this.panel)
        const [w, h] = [parseFloat(width), parseFloat(height)]
        const view = window.visualViewport
        const [below, above] = view ? [view.offsetTop + view.height, view.offsetTop] : [document.documentElement.clientHeight, 0]
        const end = left + w > document.documentElement.clientWidth && right - w >= 0
        const x = end ? right - w : left
        const up = !(bottom + h <= below && !this.covered(x, bottom, w, h)) && top - h >= above && !this.covered(x, top - h, w, h)
        this.panel.classList.toggle('end', end)
        this.panel.classList.toggle('up', up)
        if (this.layered) Object.assign(this.panel.style, { left: `${x}px`, top: `${up ? top - h : bottom}px` })
      }

      // A fixed or sticky element (a player bar, a header) under the would-be panel: it is not the panel's own ancestor, and not a layer that fills the screen.
      private covered(x: number, y: number, w: number, h: number) {
        const area = window.innerWidth * window.innerHeight
        const pinned = (el: Element) => {
          for (let n: Element | null = el; n; n = n.parentElement) {
            const { position } = getComputedStyle(n)
            if (position !== 'fixed' && position !== 'sticky') continue
            const box = n.getBoundingClientRect()
            return box.width * box.height < area / 2
          }
          return false
        }
        return [[1, 1], [w - 1, 1], [1, h - 1], [w - 1, h - 1], [w / 2, h / 2]].some(([dx, dy]) =>
          (document.elementsFromPoint?.(x + dx!, y + dy!) ?? []).some((el) => !el.contains(this) && pinned(el))
        )
      }

      private lift(show: boolean) {
        if (this.layered) show ? this.panel.showPopover() : this.panel.hidePopover()
        const on = show ? window.addEventListener : window.removeEventListener
        on.call(window, 'scroll', this.replace, show ? { capture: true, passive: true } : true)
        on.call(window, 'resize', this.replace)
        on.call(window, 'pointerdown', this.away, true)
      }

      private render() {
        if (!this.shadowRoot) return
        const fx = this.target
        const season = fx?.scheduled ?? null
        this.hidden = !season
        if (!fx || !season) return
        const [name, amount] = LABELS.get(languageOf(this)) ?? LABELS.get('en')!
        const struck = fx.muted
        this.box.dataset.tone = isLightBehind(this) ? 'light' : 'dark'
        // The icon is swapped only when it changes: replacing the node under the pointer makes Chromium fire pointerenter again, which renders again, and a click never lands.
        const look = `${season}|${struck}`
        for (const button of [this.toggle, this.mute]) {
          button.setAttribute('aria-label', name)
          button.setAttribute('aria-pressed', String(!struck))
          if (look !== this.look) button.replaceChildren(icon(season, struck))
        }
        this.look = look
        this.toggle.setAttribute('aria-expanded', String(this.open))
        this.slider.setAttribute('aria-label', amount)
        this.slider.value = String(struck ? 0 : fx.intensity)
        const opening = this.open && !this.placed
        if (opening) this.place()
        this.panel.classList.toggle('open', this.open)
        if (opening || (!this.open && this.placed)) this.lift(opening)
        this.placed = this.open
      }
    }
  )
}
