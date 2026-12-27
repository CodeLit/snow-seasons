const IDLE_TIMEOUT_MS = 2000

/** Resolves once the page has finished loading and the browser is idle (at most 2 s later), so the engine never competes with the page's own load. */
export const afterLoad = (): Promise<void> =>
  new Promise((resolve) => {
    const idle = () => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => resolve(), { timeout: IDLE_TIMEOUT_MS }) : setTimeout(resolve, 200))
    if (document.readyState === 'complete') idle()
    else window.addEventListener('load', idle, { once: true })
  })
