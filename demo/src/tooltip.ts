// One bubble for every `data-tip` element: a manual popover, so it sits in the top layer above the panel. Styled by `.tip` in style.css.
export const installTooltips = () => {
  const tip = document.createElement('div')
  tip.className = 'tip'
  tip.setAttribute('popover', 'manual')
  tip.setAttribute('role', 'tooltip')
  document.body.append(tip)

  let hold: ReturnType<typeof setTimeout> | undefined
  const hide = (force = false) => {
    if (hold && !force) return
    if (tip.matches(':popover-open')) tip.hidePopover()
  }
  const show = (el: HTMLElement, text = el.dataset.tip!) => {
    tip.textContent = text
    if (!tip.matches(':popover-open')) tip.showPopover()
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2 - tip.offsetWidth / 2
    tip.style.left = `${Math.max(8, Math.min(x, innerWidth - tip.offsetWidth - 8))}px`
    const above = r.top - tip.offsetHeight - 8
    tip.style.top = `${above < 8 ? r.bottom + 8 : above}px`
  }
  const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null)
  const release = () => {
    clearTimeout(hold)
    hold = undefined
  }

  // Not on touch: a tap would leave the bubble up after the action. Focus shows it for the keyboard only.
  document.addEventListener('pointerover', (e) => {
    const el = e.pointerType === 'touch' ? null : target(e)
    if (el) {
      release()
      show(el)
    } else hide()
  })
  document.addEventListener('focusin', (e) => {
    const el = target(e)
    if (el?.matches(':focus-visible')) show(el)
  })
  document.documentElement.addEventListener('pointerleave', () => hide())
  document.addEventListener('focusout', () => hide())
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    release()
    hide(true)
  })
  document.addEventListener(
    'scroll',
    () => {
      release()
      hide(true)
    },
    true
  )

  /** Shows `text` on `el` for `ms`, whatever the pointer does meanwhile; hovering another tip takes the bubble over. */
  return (el: HTMLElement, text: string, ms = 1500) => {
    release()
    show(el, text)
    hold = setTimeout(() => {
      hold = undefined
      hide(true)
    }, ms)
  }
}
