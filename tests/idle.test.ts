// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

// Counts the evaluations of the engine packages: a mock factory runs the first time its module is imported.
const imported = vi.hoisted(() => ({ n: 0 }))
vi.mock('@tsparticles/engine', () => ((imported.n += 1), { tsParticles: { load: async () => undefined } }))
vi.mock('@tsparticles/slim', () => ((imported.n += 1), { loadSlim: async () => {} }))
vi.mock('@tsparticles/updater-roll', () => ((imported.n += 1), { loadRollUpdater: async () => {} }))

import { createSeasonFx } from '../src/controller'
import { afterLoad } from '../src/idle'

const readyState = (value: DocumentReadyState) => Object.defineProperty(document, 'readyState', { value, configurable: true })

afterEach(() => {
  readyState('complete')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('afterLoad', () => {
  it('waits for the load event while the page is loading, then for an idle moment', async () => {
    readyState('loading')
    let idle: (() => void) | undefined
    vi.stubGlobal('requestIdleCallback', vi.fn((callback: () => void) => (idle = callback)))
    const done = vi.fn()
    afterLoad().then(done)
    await Promise.resolve()
    expect(idle).toBeUndefined()
    window.dispatchEvent(new Event('load'))
    expect(idle).toBeDefined()
    await Promise.resolve()
    expect(done).not.toHaveBeenCalled()
    idle!()
    await Promise.resolve()
    expect(done).toHaveBeenCalledOnce()
  })

  it('asks for an idle callback with a 2 s timeout once the page is complete', () => {
    const request = vi.fn()
    vi.stubGlobal('requestIdleCallback', request)
    afterLoad()
    expect(request).toHaveBeenCalledWith(expect.any(Function), { timeout: 2000 })
  })

  it('falls back to a timer without requestIdleCallback', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestIdleCallback', undefined)
    const done = vi.fn()
    afterLoad().then(done)
    await vi.advanceTimersByTimeAsync(300)
    expect(done).toHaveBeenCalledOnce()
  })
})

describe('the default engine', () => {
  it('is not imported before the page has loaded', async () => {
    readyState('loading')
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => callback())
    const fx = createSeasonFx({ season: 'christmas' })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(imported.n).toBe(0)
    window.dispatchEvent(new Event('load'))
    await vi.waitFor(() => expect(imported.n).toBe(3))
    fx.destroy()
  })
})
