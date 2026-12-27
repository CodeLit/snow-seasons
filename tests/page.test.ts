// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { isLightBehind, pileFill } from '../src/page'

const band = (style: string, attrs = '') => {
  document.body.innerHTML = `<div style="background:#fff"><section style="${style}" ${attrs}><h1>Title</h1></section></div>`
  return document.querySelector('h1')!
}

afterEach(() => (document.body.innerHTML = ''))

describe('isLightBehind', () => {
  it('reads the first painted background above the element, not the page', () => {
    expect(isLightBehind(band('background:rgb(10, 60, 30)'))).toBe(false)
    expect(isLightBehind(band('background:rgb(250, 250, 250)'))).toBe(true)
  })

  it('walks past a transparent ancestor to the one that paints', () => {
    expect(isLightBehind(band('background:transparent'))).toBe(true)
    expect(isLightBehind(band('background:rgba(0, 0, 0, 0)'))).toBe(true)
  })

  it('lets data-snow-tone on an ancestor decide, for bands painted with an image', () => {
    expect(isLightBehind(band('background:rgb(250, 250, 250)', 'data-snow-tone="dark"'))).toBe(false)
    expect(isLightBehind(band('background:transparent', 'data-snow-tone="light"'))).toBe(true)
    expect(isLightBehind(band('background:rgb(250, 250, 250)', 'data-snow-tone="nonsense"'))).toBe(true)
  })
})

describe('pileFill', () => {
  it('is slate on a light background and near-white on a dark one', () => {
    expect(pileFill(true)).toBe('#64748b')
    expect(pileFill(false)).toBe('#f4f7fb')
  })
})
