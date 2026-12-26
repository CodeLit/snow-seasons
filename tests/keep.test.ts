// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { KEEP_MAX_AGE_MS, KEEP_MAX_CHARS, keyOf, load, pack, resample, save, unpack } from '../src/keep'
import { PILE_CAP } from '../src/pile'

const HOUR = 60 * 60 * 1000
const pile = (length: number, height = 2) => new Float32Array(length).fill(height)
const key = (name: string) => `${location.pathname}#${name}`

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

describe('pack', () => {
  it('keeps heights to a byte each, so a heading of 250 columns is under 400 characters', () => {
    const heights = Float32Array.from({ length: 250 }, (_, i) => (i % 5) * 0.8)
    const text = pack(heights)
    expect(text.length).toBeLessThan(400)
    unpack(text).forEach((h, i) => expect(Math.abs(h - heights[i]!)).toBeLessThanOrEqual(PILE_CAP / 255))
  })

  it('clamps to 0..cap and reads a damaged value as an empty pile', () => {
    expect([...unpack(pack(Float32Array.of(-3, 99)))]).toEqual([0, PILE_CAP])
    expect(unpack('%%%').length).toBe(0)
  })
})

describe('resample', () => {
  it('stretches and shrinks a pile over the new width, keeping its shape', () => {
    const wide = resample(Float32Array.of(0, 4), 8)
    expect([...wide]).toEqual([0, 0, 0, 0, 4, 4, 4, 4])
    expect([...resample(wide, 2)]).toEqual([0, 4])
  })

  it('gives an empty pile for nothing stored', () => {
    expect([...resample(new Float32Array(0), 3)]).toEqual([0, 0, 0])
  })
})

describe('keyOf', () => {
  it('uses the id when there is one, else the tag, a hash of the text and the place', () => {
    const named = Object.assign(document.createElement('h1'), { id: 'top', textContent: 'A' })
    expect(keyOf(named, 0)).toBe(`${location.pathname}#top`)
    const a = Object.assign(document.createElement('h2'), { textContent: 'First' })
    const b = Object.assign(document.createElement('h2'), { textContent: 'Second' })
    expect(keyOf(a, 1)).toMatch(/#h2:[0-9a-z]+:1$/)
    expect(keyOf(a, 1)).not.toBe(keyOf(b, 1))
    expect(keyOf(a, 1)).not.toBe(keyOf(a, 2))
  })
})

describe('save and load', () => {
  it('brings a pile back through either store', () => {
    save('session', 'christmas', new Map([[key('a'), pile(10)]]))
    save('local', 'christmas', new Map([[key('b'), pile(10, 4)]]))
    expect([...load('session', 'christmas').keys()]).toEqual([key('a')])
    expect([...load('local', 'christmas').keys()]).toEqual([key('b')])
  })

  it('drops a pile older than a day, and one from another season', () => {
    const t0 = 1_000_000
    save('session', 'christmas', new Map([[key('old'), pile(4)]]), t0)
    save('session', 'easter', new Map([[key('other'), pile(4)]]), t0 + HOUR)
    save('session', 'christmas', new Map([[key('new'), pile(4)]]), t0 + HOUR)
    expect([...load('session', 'christmas', t0 + KEEP_MAX_AGE_MS + 1).keys()].sort()).toEqual([key('new')])
    expect([...load('session', 'christmas', t0 + KEEP_MAX_AGE_MS + 2 * HOUR).keys()]).toEqual([])
  })

  it('leaves out the piles of another page', () => {
    save('session', 'christmas', new Map([['/elsewhere#x', pile(4)]]))
    expect(load('session', 'christmas').size).toBe(0)
  })

  it('stays under the size cap by dropping the oldest piles first', () => {
    // 700 columns is about 940 characters a pile: far more than fit.
    for (let i = 0; i < 80; i++) save('session', 'christmas', new Map([[key(`p${i}`), pile(700)]]), 1000 + i)
    const stored = sessionStorage.getItem('seasonFxPiles')!
    expect(stored.length).toBeLessThanOrEqual(KEEP_MAX_CHARS)
    const kept = [...load('session', 'christmas', 2000).keys()]
    expect(kept).toContain(key('p79'))
    expect(kept).not.toContain(key('p0'))
  })

  it('does not throw where storage is blocked or full', () => {
    const real = Storage.prototype.setItem
    Storage.prototype.setItem = () => {
      throw new Error('full')
    }
    try {
      expect(() => save('session', 'christmas', new Map([[key('a'), pile(4)]]))).not.toThrow()
    } finally {
      Storage.prototype.setItem = real
    }
    sessionStorage.setItem('seasonFxPiles', '{not json')
    expect(load('session', 'christmas').size).toBe(0)
  })
})
