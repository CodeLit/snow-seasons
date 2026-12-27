/** A string of lights: a 1 px wire and four bulbs every 112 px, plain CSS backgrounds, still. */
const DEFAULTS = {
  light: { wire: '#14532d', red: '#c62828', gold: '#d99a00', pine: '#1b7f3b', brand: '#2563eb' },
  dark: { wire: '#3f8f5f', red: '#f87171', gold: '#fcd34d', pine: '#4ade80', brand: '#7aa7ff' }
}

const background = (light: boolean): string => {
  const colour = (name: keyof typeof DEFAULTS.light) => `var(--season-garland-${name},${DEFAULTS[light ? 'light' : 'dark'][name]})`
  const bulbs = (['red', 'gold', 'pine', 'brand'] as const).map((name, i) => {
    const x = 12 + i * 28
    return `transparent ${x}px,${colour(name)} ${x}px ${x + 3}px,transparent ${x + 3}px`
  })
  return `linear-gradient(90deg,${bulbs.join(',')}) 0 4px/112px 4px repeat-x,linear-gradient(${colour('wire')},${colour('wire')}) 0 3px/100% 1px no-repeat`
}

export interface Garland {
  /** Repaints for a light or a dark page. */
  paint(light: boolean): void
  /** Takes it down, over `fadeMs` or at once. */
  remove(fadeMs?: number): void
}

/** Hangs the garland along the top edge of `into` (a CSS selector), else along the top of the screen. */
export const hangGarland = (into: string | undefined, zIndex: number, light: boolean, fadeMs: number): Garland => {
  // shortcut: the element is looked up once; a header re-rendered later takes its garland with it until the next restart.
  const parent = into ? document.querySelector<HTMLElement>(into) : null
  if (into && !parent) console.warn(`snow-seasons: no element matches \`garland\` "${into}", hanging it on the page`)
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.className = 'season-fx-garland'
  el.dataset.seasonGarland = ''
  const place = parent ? 'position:absolute;top:0' : 'position:fixed;top:env(safe-area-inset-top,0px)'
  el.style.cssText = `${place};left:0;right:0;height:10px;pointer-events:none;z-index:${zIndex};opacity:${fadeMs ? 0 : 1};transition:opacity ${fadeMs}ms ease`
  const paint = (on: boolean) => (el.style.background = background(on))
  paint(light)
  if (parent && getComputedStyle(parent).position === 'static') {
    parent.style.position = 'relative'
    parent.dataset.seasonGarlandHost = ''
  }
  ;(parent ?? document.body).append(el)
  if (fadeMs) {
    void el.offsetWidth
    el.style.opacity = '1'
  }
  const cut = () => {
    el.remove()
    // The element gets its own position back once the last garland in it is gone.
    if (parent?.dataset.seasonGarlandHost === undefined || parent.querySelector(':scope > [data-season-garland]')) return
    parent.style.position = ''
    delete parent.dataset.seasonGarlandHost
  }
  return {
    paint,
    remove(ms) {
      if (!ms) return cut()
      el.style.opacity = '0'
      setTimeout(cut, ms)
    }
  }
}
