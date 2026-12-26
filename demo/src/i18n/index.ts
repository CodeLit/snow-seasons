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

// Each language names itself, so a reader who cannot read the current page can still find theirs; `flag` is the country the picker shows.
// Right-to-left languages are not here yet.
export const LANGS: Array<{ code: Lang; name: string; english: string; flag: string }> = [
  { code: 'en', name: 'English', english: 'English', flag: 'gb' },
  { code: 'ru', name: 'Русский', english: 'Russian', flag: 'ru' },
  { code: 'uk', name: 'Українська', english: 'Ukrainian', flag: 'ua' },
  { code: 'es', name: 'Español', english: 'Spanish', flag: 'es' },
  { code: 'pt', name: 'Português', english: 'Portuguese', flag: 'br' },
  { code: 'de', name: 'Deutsch', english: 'German', flag: 'de' },
  { code: 'fr', name: 'Français', english: 'French', flag: 'fr' },
  { code: 'it', name: 'Italiano', english: 'Italian', flag: 'it' },
  { code: 'zh', name: '中文', english: 'Chinese', flag: 'cn' },
  { code: 'ja', name: '日本語', english: 'Japanese', flag: 'jp' },
  { code: 'ko', name: '한국어', english: 'Korean', flag: 'kr' },
  { code: 'kk', name: 'Қазақша', english: 'Kazakh', flag: 'kz' }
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
