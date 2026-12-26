export interface Release {
  version: string
  date: string
  groups: { name: string; items: string[] }[]
}

/** The newest `count` released sections of a Keep a Changelog file, with their `###` groups and `- ` entries. */
export const parseChangelog = (text: string, count = 3): Release[] => {
  const releases: Release[] = []
  for (const line of text.split('\n')) {
    const head = /^## \[(\d[^\]]*)\](?: - (\S+))?/.exec(line)
    if (head) releases.push({ version: head[1]!, date: head[2] ?? '', groups: [] })
    else if (line.startsWith('## ')) releases.push({ version: '', date: '', groups: [] })
    const release = releases.at(-1)
    if (!release || head || line.startsWith('## ')) continue
    const group = /^### (.+)/.exec(line)
    if (group) release.groups.push({ name: group[1]!, items: [] })
    else if (/^[-*] /.test(line)) (release.groups.at(-1) ?? release.groups[release.groups.push({ name: '', items: [] }) - 1]!).items.push(line.slice(2))
  }
  return releases.filter((r) => r.version).slice(0, count)
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** An entry as HTML: escaped, with `code` spans. */
export const entryHtml = (entry: string) => escape(entry).replace(/`([^`]+)`/g, '<code>$1</code>')
