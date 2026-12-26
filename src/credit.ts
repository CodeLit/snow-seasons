export const CREDIT_TAG = 'codelit-credit'
export const CREDIT_URL = 'https://github.com/CodeLit'

const FONT_FAMILY = 'Codelit Caveat'

// A shadow root cannot register a font, so the face is added to the document, once, the first time a credit appears.
let fontRequested = false
const loadFont = () => {
  if (fontRequested || typeof FontFace === 'undefined') return
  fontRequested = true
  const face = new FontFace(FONT_FAMILY, `url(${new URL('./caveat-latin-600.woff2', import.meta.url).href})`, { weight: '600', display: 'swap' })
  document.fonts.add(face)
  void face.load().catch(() => undefined)
}

const STYLE = `
:host { display: inline; font: 600 1.75rem/1 '${FONT_FAMILY}', cursive; }
:host([variant='foot']) { font-size: 1.5rem; line-height: inherit; }
a { color: var(--codelit-credit-color, currentColor); text-decoration: none; }
a:hover { text-decoration: underline; }
a:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }`

/**
 * Registers `<codelit-credit variant="byline|foot">`. Importing this module touches nothing; call it in the browser (a Vue plugin,
 * `onMounted`, a Nuxt client plugin). Safe to call twice and a no-op where there is no DOM.
 */
export const defineCredit = (tag: string = CREDIT_TAG): void => {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return
  customElements.define(
    tag,
    class extends HTMLElement {
      connectedCallback() {
        loadFont()
        if (this.shadowRoot) return
        const root = this.attachShadow({ mode: 'open' })
        root.innerHTML = `<style>${STYLE}</style>by <a href="${CREDIT_URL}" rel="noopener">Codelit</a>`
      }
    }
  )
}
