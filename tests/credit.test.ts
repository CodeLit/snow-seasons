// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CREDIT_TAG, CREDIT_URL, defineCredit } from '../src/credit'

const faces: Array<{ family: string; source: string; descriptors: FontFaceDescriptors; load: ReturnType<typeof vi.fn> }> = []

class FakeFontFace {
  load = vi.fn(async () => this)
  constructor(
    public family: string,
    public source: string,
    public descriptors: FontFaceDescriptors
  ) {
    faces.push(this)
  }
}

const mount = (variant?: string) => {
  const el = document.createElement(CREDIT_TAG)
  if (variant) el.setAttribute('variant', variant)
  document.body.append(el)
  return el
}

afterEach(() => (document.body.innerHTML = ''))

describe('credit element', () => {
  it('is not registered by importing the module', () => {
    expect(customElements.get(CREDIT_TAG)).toBeUndefined()
  })

  it('renders "by" and a Codelit link that opens safely', () => {
    vi.stubGlobal('FontFace', FakeFontFace)
    Object.defineProperty(document, 'fonts', { configurable: true, value: { add: vi.fn() } })
    defineCredit()
    const root = mount().shadowRoot!
    const link = root.querySelector('a')!
    expect(root.textContent).toContain('by ')
    expect(link.textContent).toBe('Codelit')
    expect(link.getAttribute('href')).toBe(CREDIT_URL)
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.getAttribute('target')).toBe('_blank')

    // The faces are the document's, added once however many credits there are, and left to load when a character needs them.
    mount('foot')
    expect(faces.map((f) => f.source.match(/caveat-([\w-]+)-600\.woff2/)![1])).toEqual(['latin', 'cyrillic', 'cyrillic-ext'])
    for (const face of faces) {
      expect(face.descriptors).toMatchObject({ weight: '600', display: 'swap' })
      expect(face.descriptors.unicodeRange).toMatch(/^U\+/)
      expect(face.load).not.toHaveBeenCalled()
    }
    expect((document.fonts as unknown as { add: ReturnType<typeof vi.fn> }).add).toHaveBeenCalledTimes(3)
  })

  it('takes the link colour from --codelit-credit-color, falling back to the text colour', () => {
    const style = mount().shadowRoot!.querySelector('style')!.textContent!
    expect(style).toContain('var(--codelit-credit-color, currentColor)')
  })

  it('has a byline and a foot size, set by the variant attribute', () => {
    const style = mount('foot').shadowRoot!.querySelector('style')!.textContent!
    expect(style).toMatch(/:host\(\[variant='foot'\]\) \{ font-size: 1\.5rem/)
    expect(style).toMatch(/:host \{[^}]*1\.75rem/)
  })

  it('can be defined twice, and under another tag name', () => {
    expect(() => defineCredit()).not.toThrow()
    defineCredit('my-credit')
    expect(customElements.get('my-credit')).toBeDefined()
  })

  const WORDING: Array<[string, string]> = [
    ['en', 'by Codelit'], ['ru', 'от Codelit'], ['uk', 'від Codelit'], ['es', 'por Codelit'], ['pt', 'por Codelit'], ['de', 'von Codelit'],
    ['fr', 'par Codelit'], ['it', 'di Codelit'], ['zh', 'Codelit 出品'], ['ja', 'Codelit 制作'], ['ko', 'Codelit 제작'], ['kk', 'Codelit жасаған'],
    ['pl', 'od Codelit'], ['tr', 'Codelit tarafından'], ['hi', 'Codelit द्वारा'], ['id', 'oleh Codelit']
  ]
  const sentence = (el: Element) => [...el.shadowRoot!.querySelector('span')!.childNodes].map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim()

  it.each(WORDING)('speaks %s', (lang, expected) => {
    const el = document.createElement(CREDIT_TAG)
    el.setAttribute('lang', lang)
    document.body.append(el)
    expect(sentence(el)).toBe(expected)
    expect(el.shadowRoot!.querySelector('a')!.textContent).toBe('Codelit')
    expect(el.shadowRoot!.querySelector('span')!.classList.contains('system')).toBe(['zh', 'ja', 'ko', 'hi'].includes(lang))
  })

  it('takes the language from the nearest ancestor, then the browser, and reads English for one it lacks', () => {
    document.documentElement.lang = 'pt-BR'
    expect(sentence(mount())).toBe('por Codelit')
    const box = document.body.appendChild(document.createElement('div'))
    box.lang = 'de'
    const inner = box.appendChild(document.createElement(CREDIT_TAG))
    expect(sentence(inner)).toBe('von Codelit')
    const odd = document.createElement(CREDIT_TAG)
    odd.setAttribute('lang', 'xx')
    box.append(odd)
    expect(sentence(odd)).toBe('by Codelit')
    document.documentElement.removeAttribute('lang')
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('fr-CA')
    expect(sentence(mount())).toBe('par Codelit')
  })

  it('follows <html lang> while connected and stops listening once removed', async () => {
    document.documentElement.lang = 'en'
    const el = mount()
    document.documentElement.lang = 'ru'
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(sentence(el)).toBe('от Codelit')
    el.remove()
    document.documentElement.lang = 'es'
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(sentence(el)).toBe('от Codelit')
    document.documentElement.removeAttribute('lang')
  })

  it('renders once when it is moved in the page', () => {
    const el = mount()
    document.body.append(el)
    expect(el.shadowRoot!.querySelectorAll('a')).toHaveLength(1)
  })
})
