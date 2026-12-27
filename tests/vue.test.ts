// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'

const fake = vi.hoisted(() => {
  const fx = { intensity: 0.5, muted: false, container: { id: 'c' }, setOptions: vi.fn(), setIntensity: vi.fn(), setMuted: vi.fn(), refreshTokens: vi.fn(), destroy: vi.fn() }
  return { fx, create: vi.fn((_options: { onChange?: (s: { intensity: number; muted: boolean }) => void }) => fx) }
})
vi.mock('../src/controller.js', () => ({ createSeasonFx: fake.create }))

const { SeasonFx } = await import('../src/vue')

type Exposed = { setIntensity(v: number): void; setMuted(m: boolean): void; refreshTokens(): void; container(): unknown }

const mount = (props: Record<string, unknown> = {}) => {
  const root = document.createElement('div')
  const state = ref(props)
  const component = ref<Exposed | null>(null)
  const emitted: Record<string, unknown[]> = {}
  const app = createApp({
    render: () =>
      h(SeasonFx, {
        ref: (value) => (component.value = value as Exposed | null),
        ...state.value,
        'onUpdate:intensity': (v: number) => (emitted.intensity ??= []).push(v),
        'onUpdate:muted': (m: boolean) => (emitted.muted ??= []).push(m)
      })
  })
  app.mount(root)
  return { app, state, component, emitted }
}

afterEach(() => vi.clearAllMocks())

describe('SeasonFx', () => {
  it('starts the controller on mount with the props and reports its state once', () => {
    const { emitted } = mount({ season: 'easter', density: 2, storageKey: 'k' })
    const options = fake.create.mock.calls[0]![0] as Record<string, unknown>
    expect(options).toMatchObject({ season: 'easter', density: 2, storageKey: 'k', area: 'page', bandHeight: 240, piles: true, snowballs: false, melt: true, cursor: true })
    expect(emitted).toEqual({ intensity: [0.5], muted: [false] })
  })

  it('emits a model only when its value changed', () => {
    const { emitted } = mount()
    const onChange = fake.create.mock.calls[0]![0].onChange!
    onChange({ intensity: 0.5, muted: true })
    onChange({ intensity: 0.5, muted: true })
    expect(emitted).toEqual({ intensity: [0.5], muted: [false, true] })
  })

  it('pushes changed props to the controller', async () => {
    const { state } = mount({ density: 1, intensity: 0.2, muted: true })
    state.value = { density: 3, intensity: 0.9, muted: false }
    await nextTick()
    expect(fake.fx.setOptions).toHaveBeenCalledWith(expect.objectContaining({ density: 3 }))
    expect(fake.fx.setIntensity).toHaveBeenCalledWith(0.9)
    expect(fake.fx.setMuted).toHaveBeenCalledWith(false)
  })

  it('exposes the controller and destroys it on unmount', () => {
    const { app, component } = mount()
    component.value!.setIntensity(0.3)
    component.value!.setMuted(true)
    component.value!.refreshTokens()
    expect(component.value!.container()).toBe(fake.fx.container)
    expect(fake.fx.setIntensity).toHaveBeenCalledWith(0.3)
    expect(fake.fx.setMuted).toHaveBeenCalledWith(true)
    expect(fake.fx.refreshTokens).toHaveBeenCalled()
    app.unmount()
    expect(fake.fx.destroy).toHaveBeenCalled()
  })
})
