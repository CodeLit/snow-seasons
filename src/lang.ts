/** The language of an element: its own or the nearest ancestor's `lang` (normally `<html lang>`), else the browser's; the primary subtag, lower case. */
export const languageOf = (el: Element): string => (el.closest('[lang]')?.getAttribute('lang') || navigator.language || '').toLowerCase().split('-')[0]!
