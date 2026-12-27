// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSeasonFx, type SeasonFx, type SeasonFxState } from '../src/controller'
import { defineSeasonControls } from '../src/controls'

// A stand-in for the controller that records what the control asks of it.
const fakeFx = (scheduled: SeasonFx['scheduled'] = 'christmas') => {
  const listeners = new Set<(state: SeasonFxState) => void>()
  const fx = {
    intensity: 0.5,
    muted: false,
    scheduled,
    setIntensity: vi.fn((value: number) => {
      fx.intensity = value
      fx.muted = value === 0
      listeners.forEach((l) => l(fx))
    }),
    setMuted: vi.fn((muted: boolean) => {
      fx.muted = muted
      listeners.forEach((l) => l(fx))
    }),
    on: (l: (state: SeasonFxState) => void) => (listeners.add(l), () => void listeners.delete(l))
  }
  return { fx: fx as unknown as SeasonFx, raw: fx, listeners }
}

const mount = (fx?: SeasonFx) => {
  const el = document.createElement('season-controls') as HTMLElement & { fx?: SeasonFx }
  if (fx) el.fx = fx
  document.body.append(el)
  return el
}
const part = (el: Element, selector: string) => el.shadowRoot!.querySelector<HTMLElement>(selector)!

beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  defineSeasonControls()
})
afterEach(() => {
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('lang')
})

describe('<season-controls>', () => {
  it('shows a named button and slider for a due season, and nothing when none is due', () => {
    const el = mount(fakeFx().fx)
    expect(el.hidden).toBe(false)
    expect(part(el, 'button').getAttribute('aria-label')).toBe('Seasonal effect')
    expect(part(el, 'button').getAttribute('aria-pressed')).toBe('true')
    expect(part(el, 'input').getAttribute('aria-label')).toBe('Amount')
    expect(part(el, 'input').getAttribute('type')).toBe('range')
    expect(mount(fakeFx(null).fx).hidden).toBe(true)
    expect(mount().hidden).toBe(true)
  })

  it('draws the christmas button as a snowflake of three turned axes, struck through when muted', () => {
    const { fx } = fakeFx()
    const el = mount(fx)
    const paths = () => [...part(el, 'button').querySelectorAll('path')]
    expect(paths().map((p) => p.getAttribute('transform'))).toEqual([null, 'rotate(60 12 12)', 'rotate(120 12 12)'])
    fx.setMuted(true)
    expect(paths().map((p) => p.getAttribute('class'))).toEqual(['stroke', 'stroke', 'stroke', 'strike'])
    expect(paths()[3]!.getAttribute('d')).toBe('M4 4l16 16')
  })

  it('sets the level from the slider and mutes from the button', () => {
    const { fx, raw } = fakeFx()
    const el = mount(fx)
    const slider = part(el, 'input') as HTMLInputElement
    slider.value = '0.8'
    slider.dispatchEvent(new Event('input'))
    expect(raw.setIntensity).toHaveBeenCalledWith(0.8)
    part(el, 'button').click()
    expect(raw.setMuted).toHaveBeenCalledWith(true)
    // The control follows the instance: muted reads as an unpressed button and a slider at 0.
    expect(part(el, 'button').getAttribute('aria-pressed')).toBe('false')
    expect((part(el, 'input') as HTMLInputElement).value).toBe('0')
  })

  it('follows a change made elsewhere, and stops listening when removed', () => {
    const { fx, raw, listeners } = fakeFx()
    const el = mount(fx)
    raw.intensity = 0.9
    listeners.forEach((l) => l(raw))
    expect((part(el, 'input') as HTMLInputElement).value).toBe('0.9')
    el.remove()
    expect(listeners.size).toBe(0)
  })

  it('reads its labels from <html lang>, and follows a change of it', async () => {
    document.documentElement.lang = 'ru'
    const el = mount(fakeFx().fx)
    expect(part(el, 'button').getAttribute('aria-label')).toBe('Сезонный эффект')
    document.documentElement.lang = 'de'
    await new Promise((resolve) => setTimeout(resolve))
    expect(part(el, 'button').getAttribute('aria-label')).toBe('Saisoneffekt')
    document.documentElement.lang = 'xx'
    await new Promise((resolve) => setTimeout(resolve))
    expect(part(el, 'button').getAttribute('aria-label')).toBe('Seasonal effect')
  })

  // The credit speaks the same languages (tests/credit.test.ts WORDING).
  it.each(['ru', 'uk', 'es', 'pt', 'de', 'fr', 'it', 'zh', 'ja', 'ko', 'kk', 'pl', 'tr', 'hi', 'id'])('names its button in %s, not in English', (lang) => {
    document.documentElement.lang = lang
    const el = mount(fakeFx().fx)
    expect(part(el, 'button').getAttribute('aria-label')).not.toBe('Seasonal effect')
    expect(part(el, 'input').getAttribute('aria-label')).not.toBe('Amount')
  })

  // Chromium fires pointerenter again when the node under the pointer is replaced: the control must not answer that with another swap.
  it('does not feed on the pointerenter that replacing its icon brings back', () => {
    const { fx } = fakeFx()
    const el = mount(fx)
    const box = part(el, '.box')
    const toggle = part(el, 'button')
    const replace = toggle.replaceChildren.bind(toggle)
    let swaps = 0
    toggle.replaceChildren = (...nodes) => {
      replace(...nodes)
      if (++swaps < 50) box.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    }
    box.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    fx.setMuted(true)
    expect(swaps).toBeLessThan(5)
    expect(part(el, '.panel').classList.contains('open')).toBe(true)
  })

  it('opens the panel on touch with a tap and gives it a mute button', () => {
    window.matchMedia = ((query: string) => ({ matches: query === '(hover: none)', media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    const { fx, raw } = fakeFx()
    const el = mount(fx)
    part(el, 'button').click()
    expect(part(el, '.panel').classList.contains('open')).toBe(true)
    expect(raw.setMuted).not.toHaveBeenCalled()
    part(el, '.mute').click()
    expect(raw.setMuted).toHaveBeenCalledWith(true)
  })

  it('closes on a press outside it, not on a press inside, and not on a focus change that names no target', () => {
    window.matchMedia = ((query: string) => ({ matches: query === '(hover: none)', media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    const el = mount(fakeFx().fx)
    const open = () => part(el, '.panel').classList.contains('open')
    part(el, 'button').click()
    part(el, '.mute').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }))
    expect(open()).toBe(true)
    // Safari reports no target when a button is tapped while the slider has focus.
    part(el, '.box').dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }))
    expect(open()).toBe(true)
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(open()).toBe(false)
    part(el, 'button').click()
    el.remove()
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(open()).toBe(true)
  })

  describe('where the panel opens', () => {
    const rect = (r: Partial<DOMRect>) => ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, ...r }) as DOMRect
    const pinnedDiv = (box: Partial<DOMRect>, parent: HTMLElement = document.body) => {
      const div = document.createElement('div')
      div.style.position = 'fixed'
      vi.spyOn(div, 'getBoundingClientRect').mockReturnValue(rect(box))
      parent.append(div)
      return div
    }
    // happy-dom has no elementsFromPoint.
    const stack = (below: (x: number, y: number) => Element[]) => Object.assign(document, { elementsFromPoint: below })
    // The control sits 44 px tall at the bottom of an 800 px viewport; the panel is 180 x 46.
    const open = (below: (x: number, y: number) => Element[]) => {
      vi.stubGlobal('visualViewport', { offsetTop: 0, height: 800 })
      stack(below)
      const el = mount(fakeFx().fx)
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rect({ left: 10, right: 54, top: 700, bottom: 744 }))
      Object.assign(part(el, '.panel').style, { width: '180px', height: '46px' })
      part(el, '.box').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      return part(el, '.panel')
    }
    afterEach(() => {
      delete (document as Partial<Document>).elementsFromPoint
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    })

    it('opens downward when nothing is pinned under it', () => {
      expect(open(() => []).classList.contains('up')).toBe(false)
    })

    it('opens upward when a fixed bar sits under the downward placement', () => {
      const bar = pinnedDiv({ width: 1024, height: 56 })
      expect(open((_x, y) => (y >= 744 ? [bar] : [])).classList.contains('up')).toBe(true)
    })

    it('ignores a fixed layer that fills the screen, and the control\'s own fixed ancestor', () => {
      const shell = pinnedDiv({ width: 1024, height: 768 })
      expect(open(() => [shell]).classList.contains('up')).toBe(false)
      document.body.innerHTML = ''
      const header = pinnedDiv({ width: 1024, height: 56 })
      const el = document.createElement('season-controls') as HTMLElement & { fx?: SeasonFx }
      el.fx = fakeFx().fx
      header.append(el)
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rect({ left: 10, right: 54, top: 700, bottom: 744 }))
      Object.assign(part(el, '.panel').style, { width: '180px', height: '46px' })
      stack(() => [el, header])
      part(el, '.box').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      expect(part(el, '.panel').classList.contains('up')).toBe(false)
    })

    it('shows the panel in the top layer where the Popover API exists, and puts it by the control', () => {
      const showPopover = vi.fn()
      const hidePopover = vi.fn()
      Object.assign(HTMLElement.prototype, { showPopover, hidePopover })
      try {
        const panel = open(() => [])
        expect(panel.getAttribute('popover')).toBe('manual')
        expect(showPopover).toHaveBeenCalledTimes(1)
        expect(panel.style.left).toBe('10px')
        expect(panel.style.top).toBe('744px')
        part(document.querySelector('season-controls')!, '.box').dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
        expect(hidePopover).toHaveBeenCalledTimes(1)
      } finally {
        delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover
        delete (HTMLElement.prototype as Partial<HTMLElement>).hidePopover
      }
    })
  })

  it('closes the open panel with Escape', () => {
    window.matchMedia = ((query: string) => ({ matches: query === '(hover: none)', media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    const el = mount(fakeFx().fx)
    part(el, 'button').click()
    part(el, '.box').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(part(el, '.panel').classList.contains('open')).toBe(false)
  })

  it('attaches to the newest instance, also when that is created after the element', () => {
    const el = mount()
    expect(el.hidden).toBe(true)
    const fx = createSeasonFx({ date: new Date(2026, 11, 24), urlOverride: false, piles: false, loadEngine: async () => ({ load: async () => undefined }) })
    expect(el.fx).toBe(fx)
    expect(el.hidden).toBe(false)
    fx.destroy()
    expect(mount().fx).toBeUndefined()
  })

  it('builds its markup without innerHTML, for pages that require Trusted Types', () => {
    const set = vi.spyOn(Element.prototype, 'innerHTML', 'set')
    mount(fakeFx().fx)
    expect(set).not.toHaveBeenCalled()
    set.mockRestore()
  })
})
