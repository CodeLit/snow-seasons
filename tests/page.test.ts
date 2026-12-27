// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { edgeOf, isLightBehind, lightSnow, pageBehind, pileFill, pileOf } from '../src/page'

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
    expect(lightSnow(null)).toBe('#b0def8')
    expect(lightSnow([255, 255, 255])).toBe('#b0def8')
    // 1.23:1, 1.30:1 and 1.38:1 against white: light greys and blues, under the 1.4 cut.
    expect(lightSnow([226, 232, 240])).toBe('#b0def8')
    expect(lightSnow([219, 226, 236])).toBe('#b0def8')
    expect(lightSnow([213, 220, 230])).toBe('#b0def8')
    // 1.44:1, 1.49:1 and 1.73:1: over the cut, white shows on them.
    expect(lightSnow([208, 216, 226])).toBe('#ffffff')
    expect(lightSnow([203, 213, 225])).toBe('#ffffff')
    expect(lightSnow([169, 200, 232])).toBe('#ffffff')
  })
})

describe('edgeOf', () => {
  it('mixes the snow colour a fifth of the way to a cool blue, so a pile edge is its own hue a little deeper', () => {
    expect(edgeOf('#ffffff')).toBe('color-mix(in srgb, #ffffff 80%, #5b8fc7)')
    expect(edgeOf('rgb(10, 20, 30)')).toContain('rgb(10, 20, 30) 80%')
  })
})

describe('pileOf', () => {
  it('lays the default blue flakes as pale ice with a deeper rim, and every other colour as itself with edgeOf', () => {
    expect(pileOf('#b0def8')).toEqual({ body: '#cfe6f9', edge: '#a9d2ef' })
    expect(pileOf('#ffffff')).toEqual({ body: '#ffffff', edge: edgeOf('#ffffff') })
  })

  it('never swaps a colour the site chose, even the same blue', () => {
    expect(pileOf('#b0def8', true)).toEqual({ body: '#b0def8', edge: edgeOf('#b0def8') })
  })
})

describe('pileFill', () => {
  it('follows the page behind its own heading: pale ice on white, white on grey, near-white on a dark one', () => {
    expect(pileFill(band('background:rgb(255, 255, 255)'))).toBe('#cfe6f9')
    expect(pileFill(band('background:rgb(203, 213, 225)'))).toBe('#ffffff')
    expect(pileFill(band('background:rgb(10, 60, 30)'))).toBe('#f4f7fb')
  })
})
