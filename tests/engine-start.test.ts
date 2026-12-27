// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'

// Counts the evaluations of the engine packages: a mock factory runs the first time its module is imported.
const imported = vi.hoisted(() => ({ n: 0 }))
vi.mock('@tsparticles/engine', () => ((imported.n += 1), { tsParticles: { load: async () => undefined, pluginManager: { register: async () => {} } } }))
vi.mock('@tsparticles/slim', () => ((imported.n += 1), { loadSlim: async () => {} }))
vi.mock('@tsparticles/updater-roll', () => ((imported.n += 1), { loadRollUpdater: async () => {} }))

import { createSeasonFx } from '../src/controller'

afterEach(() => Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true }))

it('imports the default engine as soon as a season starts, without waiting for the page to load', async () => {
  Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true })
  const fx = createSeasonFx({ season: 'christmas' })
  await vi.waitFor(() => expect(imported.n).toBe(3))
  fx.destroy()
})
