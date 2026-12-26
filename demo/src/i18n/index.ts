import { en, type Messages } from './en'
import { ru } from './ru'
import { uk } from './uk'
import { es } from './es'
import { pt } from './pt'
import { de } from './de'
import { fr } from './fr'
import { it } from './it'
import { zh } from './zh'
import { ja } from './ja'
import { ko } from './ko'
import { kk } from './kk'

export type { Messages }

export const MESSAGES = { en, ru, uk, es, pt, de, fr, it, zh, ja, ko, kk }
export type Lang = keyof typeof MESSAGES

// Each language names itself, so a reader who cannot read the current page can still find theirs. Right-to-left languages are not here yet.
export const LANGS: Array<{ code: Lang; name: string }> = [
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
  { code: 'uk', name: 'Українська' },
  { code: 'es', name: 'Español' },
  { code: 'pt', name: 'Português' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'it', name: 'Italiano' },
  { code: 'zh', name: '中文' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'kk', name: 'Қазақша' }
]

export const isLang = (value: unknown): value is Lang => LANGS.some((l) => l.code === value)

// The first of the browser's languages the demo has; anything else reads English.
export const detectLang = (tags: readonly string[]): Lang => {
  for (const tag of tags) {
    const base = tag.toLowerCase().split('-')[0]
    if (isLang(base)) return base
  }
  return 'en'
}
