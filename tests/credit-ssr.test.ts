// @vitest-environment node
import { describe, expect, it } from 'vitest'

describe('credit on the server', () => {
  it('imports and defines nothing where there is no DOM', async () => {
    expect(typeof window).toBe('undefined')
    const { defineCredit } = await import('../src/credit')
    expect(() => defineCredit()).not.toThrow()
  })
})
