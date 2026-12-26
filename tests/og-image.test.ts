import { describe, expect, it } from 'vitest'
import { ogImagePlugin } from '../demo/og-image'

const html = '<meta property="og:image" content="https://x.test/p/og.png" /><meta name="twitter:image" content="https://x.test/p/og.png" />'
const run = (date: string) => (ogImagePlugin(() => new Date(date)).transformIndexHtml as (html: string) => string)(html)

describe('og image', () => {
  it.each(['2026-12-20T06:00:00', '2026-12-25T12:00:00', '2027-01-07T23:00:00'])('uses the Christmas card on %s', (date) => {
    expect(run(date)).toBe(html.replaceAll('/og.png', '/og-christmas.png'))
  })

  it.each(['2026-12-19T23:00:00', '2027-01-08T06:00:00', '2026-07-01T12:00:00'])('keeps the default card on %s', (date) => {
    expect(run(date)).toBe(html)
  })
})
