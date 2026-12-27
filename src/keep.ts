import { ROOF_CAP } from './pile.js'

/** Where the piles are kept: the tab (`'session'`) or the browser (`'local'`). */
export type KeepMode = 'session' | 'local'

const STORAGE_KEY = 'seasonFxPiles'
/** A pile older than this is a different visit. */
export const KEEP_MAX_AGE_MS = 24 * 60 * 60 * 1000
/** The whole entry list stays under this many characters; the oldest go first. */
export const KEEP_MAX_CHARS = 50_000

type Entry = { t: number; season: string; h: string }
type Book = Record<string, Entry>

/** Heights in 0..ROOF_CAP as one byte each, base64: a 500 px heading is about 340 characters. */
export const pack = (heights: Float32Array): string => {
  const bytes = Uint8Array.from(heights, (h) => Math.round((Math.min(ROOF_CAP, Math.max(0, h)) / ROOF_CAP) * 255))
  let binary = ''
  bytes.forEach((b) => (binary += String.fromCharCode(b)))
  return btoa(binary)
}

export const unpack = (text: string): Float32Array => {
  try {
    return Float32Array.from(atob(text), (c) => (c.charCodeAt(0) / 255) * ROOF_CAP)
  } catch {
    return new Float32Array(0)
  }
}

/** The same pile over `length` columns, for a heading whose width changed. */
export const resample = (heights: Float32Array, length: number): Float32Array => {
  if (!heights.length) return new Float32Array(length)
  return Float32Array.from({ length }, (_, i) => heights[Math.min(heights.length - 1, Math.floor((i * heights.length) / length))]!)
}

const store = (mode: KeepMode): Storage | undefined => {
  try {
    return mode === 'local' ? localStorage : sessionStorage
  } catch {
    // Storage can be blocked; the piles then simply start bare.
    return undefined
  }
}

const read = (mode: KeepMode): Book => {
  try {
    return JSON.parse(store(mode)?.getItem(STORAGE_KEY) ?? '{}') as Book
  } catch {
    return {}
  }
}

/** Keys for the given elements, none of which carries the page: its id, else its tag and a hash of its text, numbered when several share them. A heading met on every page keeps one pile across them. */
export const keysOf = (els: HTMLElement[]): Map<HTMLElement, string> => {
  const seen = new Map<string, number>()
  return new Map(
    els.map((el) => {
      let hash = 0
      for (const ch of el.textContent ?? '') hash = (hash * 31 + ch.charCodeAt(0)) | 0
      const base = el.id || `${el.tagName.toLowerCase()}:${(hash >>> 0).toString(36)}`
      const n = seen.get(base) ?? 0
      seen.set(base, n + 1)
      return [el, n ? `${base}:${n}` : base]
    })
  )
}

/** What is kept for this season, whatever page it was left on, with anything stale dropped. */
export const load = (mode: KeepMode, season: string, now = Date.now()): Map<string, Float32Array> => {
  const kept = new Map<string, Float32Array>()
  for (const [key, entry] of Object.entries(read(mode))) {
    if (entry.season === season && now - entry.t <= KEEP_MAX_AGE_MS) kept.set(key, unpack(entry.h))
  }
  return kept
}

/** Writes the given piles over what is stored, then evicts the oldest entries until the list fits. */
export const save = (mode: KeepMode, season: string, piles: Map<string, Float32Array>, now = Date.now()): void => {
  const storage = store(mode)
  if (!storage) return
  const book: Book = {}
  for (const [key, entry] of Object.entries(read(mode))) if (now - entry.t <= KEEP_MAX_AGE_MS) book[key] = entry
  for (const [key, heights] of piles) book[key] = { t: now, season, h: pack(heights) }
  const order = Object.keys(book).sort((a, b) => book[a]!.t - book[b]!.t)
  while (order.length && JSON.stringify(book).length > KEEP_MAX_CHARS) delete book[order.shift()!]
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(book))
  } catch {
    // Over the browser's own quota: keep what was there.
  }
}
