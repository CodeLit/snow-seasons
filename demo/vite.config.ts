import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const src = (file: string) => fileURLToPath(new URL(`../src/${file}`, import.meta.url))

// The demo imports the package the way a consumer does; the aliases point it at the sources.
export default defineConfig({
  base: './',
  plugins: [vue()],
  resolve: { alias: [{ find: /^season-fx\/vue$/, replacement: src('vue.ts') }, { find: /^season-fx$/, replacement: src('index.ts') }] },
  build: { outDir: '../dist-demo', emptyOutDir: true }
})
