// Self-contained ESM for pages with no bundler or import map: tsParticles is inlined and the engine stays a lazy chunk under dist/bundle/.
//   node scripts/bundle.mjs
import { build } from 'vite'
import { fileURLToPath } from 'node:url'

const src = (file) => fileURLToPath(new URL(`../src/${file}`, import.meta.url))

// Vite would inline the credit's fonts (162 kB for three scripts, one used). `import.meta['url']` hides the URL from its asset handling, so the fonts stay the files next to the bundle, as for dist/credit.js.
const keepFontUrls = {
  name: 'keep-font-urls',
  enforce: 'pre',
  transform: (code, id) => (id === src('credit.ts') ? code.replaceAll('import.meta.url', "import.meta['url']") : null)
}

await build({
  logLevel: 'warn',
  configFile: false,
  publicDir: false,
  plugins: [keepFontUrls],
  build: {
    outDir: fileURLToPath(new URL('../dist', import.meta.url)),
    emptyOutDir: false,
    minify: 'esbuild',
    lib: { entry: { 'snow-seasons.bundle': src('bundle.ts'), 'credit.bundle': src('credit.ts') }, formats: ['es'] },
    rollupOptions: { output: { chunkFileNames: 'bundle/[name]-[hash].js' } }
  }
})
