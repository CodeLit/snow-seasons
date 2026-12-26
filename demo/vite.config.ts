import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { ogImagePlugin } from './og-image'

const src = (file: string) => fileURLToPath(new URL(`../src/${file}`, import.meta.url))

// The demo imports the package the way a consumer does; the aliases point it at the sources.
export default defineConfig({
  base: './',
  plugins: [vue(), ogImagePlugin()],
  resolve: { alias: [{ find: /^snow-seasons\/vue$/, replacement: src('vue.ts') }, { find: /^snow-seasons$/, replacement: src('index.ts') }] },
  build: { outDir: '../dist-demo', emptyOutDir: true }
})
