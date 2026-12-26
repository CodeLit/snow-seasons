import { describe, expect, it } from 'vitest'
import { entryHtml, parseChangelog } from '../demo/src/changelog'

const TEXT = `# Changelog

## [Unreleased]

## [1.1.0] - 2026-12-26

Intro line.

### Added

- First \`thing\`
- Second

### Fixed

- A bug

## [0.1.1] - 2026-12-25

- Loose entry

## [0.1.0] - 2026-12-24

### Added

- Old
`

describe('parseChangelog', () => {
  it('skips Unreleased and reads versions, dates, groups and entries', () => {
    const [newest, second] = parseChangelog(TEXT)
    expect(newest).toEqual({ version: '1.1.0', date: '2026-12-26', groups: [{ name: 'Added', items: ['First `thing`', 'Second'] }, { name: 'Fixed', items: ['A bug'] }] })
    expect(second!.groups).toEqual([{ name: '', items: ['Loose entry'] }])
  })

  it('returns only the newest versions asked for', () => {
    expect(parseChangelog(TEXT, 2).map((r) => r.version)).toEqual(['1.1.0', '0.1.1'])
  })
})

describe('entryHtml', () => {
  it('escapes markup and turns backticks into code', () => {
    expect(entryHtml('a <b> `c & d`')).toBe('a &lt;b&gt; <code>c &amp; d</code>')
  })
})
