const RGB = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/

/** Whether the page behind the snow is light: the first painted background from the middle of the screen up to the root, the system scheme when none is. */
export const pageIsLight = (): boolean => {
  for (let el: Element | null = document.elementFromPoint?.(innerWidth / 2, innerHeight / 2) ?? document.body; el; el = el.parentElement) {
    const [, r, g, b, a] = RGB.exec(getComputedStyle(el).backgroundColor) ?? []
    if (r !== undefined && parseFloat(a ?? '1') > 0) return 0.2126 * +r + 0.7152 * +g! + 0.0722 * +b! > 140
  }
  return !window.matchMedia('(prefers-color-scheme: dark)').matches
}
