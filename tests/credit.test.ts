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
    expect(link.getAttribute('rel')).toBe('noopener')

    // The face is the document's, asked for once however many credits there are.
    mount('foot')
    expect(faces).toHaveLength(1)
    expect(faces[0]!.descriptors).toMatchObject({ weight: '600', display: 'swap' })
    expect(faces[0]!.source).toMatch(/url\(.*caveat-latin-600\.woff2\)/)
    expect((document.fonts as unknown as { add: ReturnType<typeof vi.fn> }).add).toHaveBeenCalledOnce()
    expect(faces[0]!.load).toHaveBeenCalledOnce()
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

  it('renders once when it is moved in the page', () => {
    const el = mount()
    document.body.append(el)
    expect(el.shadowRoot!.querySelectorAll('a')).toHaveLength(1)
  })
})
