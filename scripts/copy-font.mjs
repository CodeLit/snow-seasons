// tsc copies no assets: the credit's fonts and their licence go next to dist/credit.js, where `new URL('./caveat-<script>-600.woff2', import.meta.url)` finds them.
import { copyFileSync } from 'node:fs'

for (const file of ['caveat-latin-600.woff2', 'caveat-cyrillic-600.woff2', 'caveat-cyrillic-ext-600.woff2', 'caveat-OFL.txt']) {
  copyFileSync(new URL(`../src/${file}`, import.meta.url), new URL(`../dist/${file}`, import.meta.url))
}
