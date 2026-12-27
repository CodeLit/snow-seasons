// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { SWATCHES } from '../demo/src/background'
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
  const FULL = { width: innerWidth, height: innerHeight }
  const SMALL = { width: 120, height: 40 }
  const stack = (...els: [Element, { width: number; height: number }][]) => {
    els.forEach(([el, size]) => (el.getBoundingClientRect = () => size as DOMRect))
    document.elementsFromPoint = () => els.map(([el]) => el)
  }

  it('ignores data-snow-tone: that is for piles, a marked hero does not flip the flakes', () => {
    const h1 = band('background:rgb(250, 250, 250)', 'data-snow-tone="dark"')
    stack([h1, FULL])
    expect(isLightBehind(h1)).toBe(false)
    expect(pageBehind().light).toBe(true)
  })

  it('never lets a button or a small element set the tone: the page behind it does', () => {
    document.body.innerHTML = '<div style="background:rgb(255, 255, 255)"><button style="background:rgb(29, 78, 216)">Soon</button><h1 style="background:rgb(0, 0, 0)">Hi</h1></div>'
    const [page, button, h1] = ['div', 'button', 'h1'].map((tag) => document.querySelector(tag)!)
    stack([button!, SMALL], [h1!, SMALL], [page!, FULL])
    expect(pageBehind()).toEqual({ light: true, back: [255, 255, 255] })
  })

  it('skips a large control too, and falls back to the body when nothing covers the screen', () => {
    document.body.innerHTML = '<a href="/" style="background:rgb(0, 0, 0)"><div>Card</div></a>'
    document.body.style.background = 'rgb(240, 240, 240)'
    const card = document.querySelector('div')!
    stack([card, FULL])
    expect(pageBehind().back).toEqual([240, 240, 240])
    document.elementsFromPoint = () => []
    expect(pageBehind().back).toEqual([240, 240, 240])
    document.body.style.background = ''
  })
})

describe('lightSnow', () => {
  it('is white where it shows, pale blue on a nearly white page and deep ice on a pale one', () => {
    expect(lightSnow(null)).toBe('#b0def8')
    expect(lightSnow([255, 255, 255])).toBe('#b0def8')
    expect(lightSnow([241, 245, 249])).toBe('#b0def8')
    // Too pale for white (under 1.4:1) and for sky blue (under 1.3:1): light greys and blues.
    expect(lightSnow([226, 232, 240])).toBe('#8fc3ea')
    expect(lightSnow([219, 226, 236])).toBe('#8fc3ea')
    expect(lightSnow([213, 220, 230])).toBe('#8fc3ea')
    // 1.44:1, 1.49:1 and 1.73:1: over the cut, white shows on them.
    expect(lightSnow([208, 216, 226])).toBe('#ffffff')
    expect(lightSnow([203, 213, 225])).toBe('#ffffff')
    expect(lightSnow([169, 200, 232])).toBe('#ffffff')
  })

  // The owner saw the first blue swatch with almost invisible snow: every preset page must give flakes that show.
  const hex = (colour: string) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)) as [number, number, number]
  const lum = (rgb: number[]) => rgb.reduce((sum, v, i) => sum + ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!, 0)
  const light = SWATCHES.filter(({ key }) => key !== 'bgDark').flatMap(({ colors }) => colors)

  it.each(light)('shows on the preset page %s with at least 1.3:1', (page) => {
    const snow = lightSnow(hex(page))
    const [hi, lo] = [lum(hex(snow)), lum(hex(page))].sort((a, b) => b - a) as [number, number]
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(1.3)
  })

  it('keeps the approved looks: white on the blue and grey mid-tones, pale blue on white, deep ice on the lightest blue', () => {
    expect(light.map((page) => lightSnow(hex(page)))).toEqual([
      '#8fc3ea', '#ffffff', '#ffffff', '#ffffff', '#ffffff',
      '#b0def8', '#8fc3ea', '#8fc3ea', '#ffffff', '#ffffff',
      '#b0def8'
    ])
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
    expect(pileOf('#8fc3ea')).toEqual({ body: '#8fc3ea', edge: edgeOf('#8fc3ea') })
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
