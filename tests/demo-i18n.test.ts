import { describe, expect, it } from 'vitest'
import { LANGS, MESSAGES, detectLang, type Messages } from '../demo/src/i18n'

const keys = Object.keys(MESSAGES.en) as Array<keyof Messages>

describe('demo translations', () => {
  it('lists the twelve languages, each named in itself', () => {
    expect(LANGS).toHaveLength(12)
    expect(LANGS.map((l) => l.code).sort()).toEqual(Object.keys(MESSAGES).sort())
  })

  it.each(LANGS.map((l) => l.code))('%s has every key, filled in', (code) => {
    expect(Object.keys(MESSAGES[code]).sort()).toEqual([...keys].sort())
    for (const key of keys) expect(MESSAGES[code][key].trim(), `${code}.${key}`).not.toBe('')
  })

  it('translates the copy rather than repeating English', () => {
    // Words that are the same in a language are allowed to match: "Halloween" everywhere, "Carnaval" in Spanish and Portuguese, "Page" in French, "Simple" in Spanish and French.
    const mayMatch = new Set(['halloween', 'carnaval', 'playground', 'pageHead', 'lookHead', 'codePanel', 'cursorChip', 'flakeSimple'])
    for (const { code } of LANGS.filter((l) => l.code !== 'en')) {
      const untranslated = keys.filter((k) => !mayMatch.has(k) && MESSAGES[code][k] === MESSAGES.en[k])
      expect(untranslated, code).toEqual([])
    }
  })
})

describe('detectLang', () => {
  it('takes the first browser language the demo has', () => {
    expect(detectLang(['pt-BR', 'en'])).toBe('pt')
    expect(detectLang(['sv', 'KK-kz'])).toBe('kk')
    expect(detectLang(['zh-Hans-CN'])).toBe('zh')
  })

  it('reads English for anything else, and for nothing', () => {
    expect(detectLang(['ar', 'he'])).toBe('en')
    expect(detectLang([])).toBe('en')
    expect(detectLang(['constructor', ''])).toBe('en')
  })
})
