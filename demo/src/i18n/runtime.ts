import { ref, watch } from 'vue'
import { MESSAGES, detectLang, isLang, type Lang, type Messages } from './index'

const KEY = 'seasonFxDemoLang'
const saved = () => {
  try {
    const value = localStorage.getItem(KEY)
    return isLang(value) ? value : null
  } catch {
    return null
  }
}

export const lang = ref<Lang>(saved() ?? detectLang(navigator.languages?.length ? navigator.languages : [navigator.language ?? '']))
export const setLang = (next: Lang) => {
  lang.value = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Private mode: the choice lasts until reload.
  }
}

// The credit element follows <html lang>.
watch(lang, (value) => (document.documentElement.lang = value), { immediate: true })

// Reading through the proxy tracks `lang`, so a template shows `t.title` and follows a switch.
export const t: Messages = new Proxy({} as Messages, { get: (_, key) => MESSAGES[lang.value][key as keyof Messages] })
