// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StrictMode, createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { cleanup, render } from '@testing-library/react'

const fake = vi.hoisted(() => {
  const fx = { setOptions: vi.fn(), setIntensity: vi.fn(), setMuted: vi.fn(), destroy: vi.fn() }
  return { fx, create: vi.fn((_options: { onChange?: (s: { intensity: number; muted: boolean }) => void }) => fx) }
})
vi.mock('../src/controller.js', () => ({ createSeasonFx: fake.create }))

const { SeasonFx, useSeasonFx } = await import('../src/react')

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('SeasonFx for React', () => {
  it('renders nothing and starts the controller with its props after mount', () => {
    const { container } = render(createElement(SeasonFx, { season: 'easter', density: 2, storageKey: 'k' }))
    expect(container.innerHTML).toBe('')
    expect(fake.create.mock.calls[0]![0]).toMatchObject({ season: 'easter', density: 2, storageKey: 'k' })
  })

  it('leaves snowballs to the controller default (off) and passes the option through when set', () => {
    render(createElement(SeasonFx, { season: 'easter' }))
    expect(fake.create.mock.calls[0]![0]).not.toHaveProperty('snowballs', true)
    cleanup()
    render(createElement(SeasonFx, { season: 'easter', snowballs: true }))
    expect(fake.create.mock.calls[1]![0]).toMatchObject({ snowballs: true })
  })

  it('does nothing on the server', () => {
    expect(renderToString(createElement(SeasonFx, { season: 'easter' }))).toBe('')
    expect(fake.create).not.toHaveBeenCalled()
  })

  it('applies a changed look live and ignores a rerender with the same content', () => {
    const { rerender } = render(createElement(SeasonFx, { tokens: { snow: ['#fff'] }, speed: 1 }))
    fake.fx.setOptions.mockClear()
    rerender(createElement(SeasonFx, { tokens: { snow: ['#fff'] }, speed: 1 }))
    expect(fake.fx.setOptions).not.toHaveBeenCalled()
    rerender(createElement(SeasonFx, { tokens: { snow: ['#fff'] }, speed: 2 }))
    expect(fake.fx.setOptions).toHaveBeenCalledWith(expect.objectContaining({ speed: 2 }))
    expect(fake.create).toHaveBeenCalledTimes(1)
  })

  it('follows intensity and muted, and reports the controller\'s own changes', () => {
    const onChange = vi.fn()
    const { rerender } = render(createElement(SeasonFx, { intensity: 0.2, muted: false, onChange }))
    expect(fake.fx.setIntensity).toHaveBeenCalledWith(0.2)
    rerender(createElement(SeasonFx, { intensity: 0.9, muted: true, onChange }))
    expect(fake.fx.setIntensity).toHaveBeenLastCalledWith(0.9)
    expect(fake.fx.setMuted).toHaveBeenLastCalledWith(true)
    fake.create.mock.calls[0]![0].onChange!({ intensity: 0.4, muted: false })
    expect(onChange).toHaveBeenCalledWith({ intensity: 0.4, muted: false })
  })

  it('leaves intensity and muted to the stored ones when they are not passed', () => {
    render(createElement(SeasonFx, {}))
    expect(fake.fx.setIntensity).not.toHaveBeenCalled()
    expect(fake.fx.setMuted).not.toHaveBeenCalled()
  })

  it('destroys the controller on unmount, and survives StrictMode mounting twice', () => {
    const { unmount } = render(createElement(StrictMode, null, createElement(SeasonFx, {})))
    expect(fake.create).toHaveBeenCalledTimes(2)
    expect(fake.fx.destroy).toHaveBeenCalledTimes(1)
    unmount()
    expect(fake.fx.destroy).toHaveBeenCalledTimes(2)
  })

  it('useSeasonFx hands back the controller once mounted', () => {
    let seen: unknown[] = []
    const Probe = () => {
      seen.push(useSeasonFx({ season: 'halloween' }))
      return null
    }
    render(createElement(Probe))
    expect(seen[0]).toBeNull()
    expect(seen.at(-1)).toBe(fake.fx)
  })
})
