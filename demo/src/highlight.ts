import hljs from 'highlight.js/lib/core'
import javascript from 'highlight.js/lib/languages/javascript'
import xml from 'highlight.js/lib/languages/xml'

// xml covers a Vue single-file component; it hands the <script> body to javascript.
hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('xml', xml)

/** HTML for the snippet, with every character escaped and wrapped in `hljs-*` spans. */
export const highlight = (code: string, language: 'xml' | 'javascript' = 'xml'): string => hljs.highlight(code, { language }).value
