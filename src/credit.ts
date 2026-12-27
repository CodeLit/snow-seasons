import { languageOf } from './lang.js'

export const CREDIT_TAG = 'codelit-credit'
export const CREDIT_URL = 'https://github.com/CodeLit'

const FONT_FAMILY = 'Codelit Caveat'

// Text before and after the "Codelit" link. A language without an entry reads English.
const PHRASES = new Map<string, readonly [string, string]>([
  ['en', ['by ', '']],
  ['ru', ['от ', '']],
  ['uk', ['від ', '']],
  ['es', ['por ', '']],
  ['pt', ['por ', '']],
  ['de', ['von ', '']],
  ['fr', ['par ', '']],
  ['it', ['di ', '']],
  ['zh', ['', ' 出品']],
  ['ja', ['', ' 制作']],
  ['ko', ['', ' 제작']],
  ['kk', ['', ' жасаған']],
  ['pl', ['od ', '']],
  ['tr', ['', ' tarafından']],
  ['hi', ['', ' द्वारा']],
  ['id', ['oleh ', '']]
])
// Caveat has no CJK or Devanagari glyphs: these read in the system font, a little smaller so the Latin "Codelit" does not tower over them.
const SYSTEM_FONT = new Set(['zh', 'ja', 'ko', 'hi'])

// One file per script, each used only by the text that needs it: the browser downloads a face the first time a character in its range is drawn.
const FACES = [
  ['latin', 'U+0-FF, U+131, U+152-153, U+2BC, U+2C6, U+2DA, U+2DC, U+300-304, U+308, U+323, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215'],
  ['cyrillic', 'U+400-45F, U+490-491, U+4B0-4B1, U+2116'],
  ['cyrillic-ext', 'U+462-463, U+46A-46B, U+472-475, U+48A-48F, U+492-4A5, U+4A8-4AF, U+4B2-4FF, U+510-513, U+51A-51D, U+524-529, U+52E-52F, U+20B4']
] as const

// A shadow root cannot register a font, so the faces are added to the document, once, the first time a credit appears.
let fontsAdded = false
const addFonts = () => {
  if (fontsAdded || typeof FontFace === 'undefined') return
  fontsAdded = true
  for (const [script, unicodeRange] of FACES) {
    const url = new URL(`./caveat-${script}-600.woff2`, import.meta.url).href
    document.fonts.add(new FontFace(FONT_FAMILY, `url(${url})`, { weight: '600', display: 'swap', unicodeRange }))
  }
}

const STYLE = `
:host { display: inline; font: 600 1.75rem/1 '${FONT_FAMILY}', cursive; }
:host([variant='foot']) { font-size: 1.5rem; line-height: inherit; }
.system { font: 500 0.7em/1 system-ui, sans-serif; }
a { color: var(--codelit-credit-color, currentColor); text-decoration: none; }
a:hover { text-decoration: underline; }
a:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }`

/**
 * @internal Not part of the documented API: it signs the author's own pages.
 * Registers `<codelit-credit variant="byline|foot" lang="…">`. The language is the `lang` attribute, else the nearest ancestor's
 * (normally `<html lang>`, watched for changes), else the browser's. Importing this module touches nothing; call it in the browser (a
 * Vue plugin, `onMounted`, a Nuxt client plugin). Safe to call twice and a no-op where there is no DOM.
 */
export const defineCredit = (tag: string = CREDIT_TAG): void => {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return
  customElements.define(
    tag,
    class extends HTMLElement {
      static observedAttributes = ['lang']
      // shortcut: only <html lang> is watched, not a `lang` changed on another ancestor; set the attribute on the element for that.
      private watcher = new MutationObserver(() => this.render())

      connectedCallback() {
        addFonts()
        if (!this.shadowRoot) this.attachShadow({ mode: 'open' })
        this.render()
        this.watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
      }

      disconnectedCallback() {
        this.watcher.disconnect()
      }

      attributeChangedCallback() {
        if (this.shadowRoot) this.render()
      }

      private render() {
        const tag = languageOf(this)
        const lang = PHRASES.has(tag) ? tag : 'en'
        const [before, after] = PHRASES.get(lang)!
        // Built with DOM calls, not innerHTML: a page under `require-trusted-types-for 'script'` rejects a string assigned to it.
        const style = document.createElement('style')
        style.textContent = STYLE
        const span = document.createElement('span')
        if (SYSTEM_FONT.has(lang)) span.className = 'system'
        const link = Object.assign(document.createElement('a'), { href: CREDIT_URL, target: '_blank', rel: 'noopener noreferrer', textContent: 'Codelit' })
        span.append(before, link, after)
        this.shadowRoot!.replaceChildren(style, span)
      }
    }
  )
}
