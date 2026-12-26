// Gzipped size of what a page downloads: the core that ships with the app, and the tsParticles chunks that load only inside a season window.
//   node scripts/size.mjs
import { build } from 'vite'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const entry = fileURLToPath(new URL('../src/index.ts', import.meta.url))
const result = await build({
  logLevel: 'silent',
  configFile: false,
  build: {
    write: false,
    minify: 'esbuild',
    lib: { entry, formats: ['es'], fileName: 'index' },
    rollupOptions: { output: { inlineDynamicImports: false } }
  }
})

const gz = (code) => gzipSync(code).length
const chunks = [result].flat().flatMap((r) => r.output).filter((o) => o.type === 'chunk')
const core = chunks.find((c) => c.isEntry)
const lazy = chunks.filter((c) => !c.isEntry)
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`
console.log(JSON.stringify({ coreGzip: kb(gz(core.code)), lazyChunks: lazy.length, lazyGzip: kb(lazy.reduce((sum, c) => sum + gz(c.code), 0)) }))
