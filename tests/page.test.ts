// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { isLightBehind, lightSnow, pageBehind, pileFill } from '../src/page'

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

describe('pageBehind', () => {
  it('ignores data-snow-tone: that is for piles, a marked hero does not flip the flakes', () => {
    const h1 = band('background:rgb(250, 250, 250)', 'data-snow-tone="dark"')
    document.elementFromPoint = () => h1
    expect(isLightBehind(h1)).toBe(false)
    expect(pageBehind().light).toBe(true)
  })
})

describe('lightSnow', () => {
  it('is white where it shows on the page and pale blue on a page that is nearly white', () => {
    expect(lightSnow(null).fill).toBe('#68ccfb')
    expect(lightSnow([255, 255, 255]).fill).toBe('#68ccfb')
    // 1.22:1 against white, just under the cut.
    expect(lightSnow([230, 234, 240]).fill).toBe('#68ccfb')
    // 1.30:1, the demo's grey page.
    expect(lightSnow([219, 226, 236]).fill).toBe('#ffffff')
    expect(lightSnow([219, 226, 236]).edge).toBe('transparent')
    expect(lightSnow([255, 255, 255]).edge).not.toBe('transparent')
  })
})

describe('pileFill', () => {
  it('follows the page behind its own heading: blue on white, white on grey, near-white on a dark one', () => {
    expect(pileFill(band('background:rgb(255, 255, 255)'))).toBe('#68ccfb')
    expect(pileFill(band('background:rgb(219, 226, 236)'))).toBe('#ffffff')
    expect(pileFill(band('background:rgb(10, 60, 30)'))).toBe('#f4f7fb')
  })
})
