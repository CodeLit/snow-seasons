import type { Plugin } from 'vite'
import { activeSeason } from '../src/season'

// Social cards are static, so the build picks the Christmas card during the Christmas window; scheduled Pages runs rebuild at both ends of it.
export const ogImagePlugin = (now: () => Date = () => new Date()): Plugin => ({
  name: 'og-image',
  apply: 'build',
  transformIndexHtml: (html) => (activeSeason(now()) === 'christmas' ? html.replaceAll('/og.png', '/og-christmas.png') : html)
})
