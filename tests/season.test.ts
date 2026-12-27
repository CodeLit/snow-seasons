import { describe, expect, it, vi } from 'vitest'
import { activeSeason, allowedSeasons, easterSunday, seasonOverride } from '../src/season'

const on = (y: number, m: number, d: number) => activeSeason(new Date(y, m - 1, d))

describe('allowed seasons', () => {
  const christmas = new Date(2026, 11, 25)
  it('only the listed seasons start by date; an empty list means never', () => {
    expect(activeSeason(christmas, null, ['christmas', 'halloween'])).toBe('christmas')
    expect(activeSeason(christmas, null, ['halloween'])).toBeNull()
    expect(activeSeason(christmas, null, [])).toBeNull()
  })

  it('{ except } allows all the others', () => {
    expect(allowedSeasons({ except: ['halloween', 'valentine'] })).toEqual(['christmas', 'easter', 'carnaval'])
    expect(activeSeason(christmas, null, allowedSeasons({ except: ['christmas'] }))).toBeNull()
    expect(activeSeason(christmas, null, allowedSeasons({ except: ['halloween'] }))).toBe('christmas')
    expect(allowedSeasons(undefined)).toHaveLength(5)
  })

  it('an unknown name warns and is ignored', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(allowedSeasons(['christmas', 'nope' as never])).toEqual(['christmas'])
    expect(allowedSeasons({ except: ['nope' as never] })).toHaveLength(5)
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('a forced season ignores the list', () => {
    expect(activeSeason(christmas, 'easter', [])).toBe('easter')
    expect(activeSeason(christmas, 'off', ['christmas'])).toBeNull()
  })

  it('a season left out steps aside for the next one that matches the day', () => {
    // 10 Feb 2029 is the first day of carnaval and of Valentine alike.
    const day = new Date(2029, 1, 10)
    expect(activeSeason(day)).toBe('carnaval')
    expect(activeSeason(day, null, ['valentine', 'christmas'])).toBe('valentine')
  })
})

describe('easter', () => {
  it.each([
    [2024, 3, 31],
    [2025, 4, 20],
    [2026, 4, 5],
    [2027, 3, 28]
  ])('%i falls on %i/%i', (year, month, day) => {
    expect(easterSunday(year)).toEqual({ month, day })
  })
})

describe('season windows', () => {
  it('christmas runs Dec 20 to Jan 7 and wraps the year', () => {
    expect(on(2026, 12, 19)).toBeNull()
    expect(on(2026, 12, 20)).toBe('christmas')
    expect(on(2026, 12, 31)).toBe('christmas')
    expect(on(2027, 1, 1)).toBe('christmas')
    expect(on(2027, 1, 7)).toBe('christmas')
    expect(on(2027, 1, 8)).toBeNull()
  })

  it('halloween runs Oct 25 to Nov 1', () => {
    expect(on(2026, 10, 24)).toBeNull()
    expect(on(2026, 10, 25)).toBe('halloween')
    expect(on(2026, 11, 1)).toBe('halloween')
    expect(on(2026, 11, 2)).toBeNull()
  })

  it('valentine runs Feb 10 to 14', () => {
    expect(on(2030, 2, 9)).toBeNull()
    expect(on(2030, 2, 10)).toBe('valentine')
    expect(on(2030, 2, 14)).toBe('valentine')
    expect(on(2030, 2, 15)).toBeNull()
  })

  it('easter runs Good Friday to Easter Monday (2026: Apr 3 to 6)', () => {
    expect(on(2026, 4, 2)).toBeNull()
    expect(on(2026, 4, 3)).toBe('easter')
    expect(on(2026, 4, 5)).toBe('easter')
    expect(on(2026, 4, 6)).toBe('easter')
    expect(on(2026, 4, 7)).toBeNull()
  })

  it('carnaval runs Easter -50 to -46 (2027: Feb 6 to 10)', () => {
    expect(on(2027, 2, 5)).toBeNull()
    expect(on(2027, 2, 6)).toBe('carnaval')
    expect(on(2027, 2, 10)).toBe('carnaval')
  })

  it('carnaval beats valentine where they overlap, and valentine takes over after', () => {
    expect(on(2027, 2, 10)).toBe('carnaval')
    expect(on(2027, 2, 11)).toBe('valentine')
  })

  it('is null in an ordinary week', () => {
    expect(on(2026, 6, 15)).toBeNull()
  })
})

describe('overrides', () => {
  it('parses ?season=<id>, ?season=off, ?snow=1 and ?snow=0', () => {
    expect(seasonOverride('?season=halloween')).toBe('halloween')
    expect(seasonOverride('?season=off')).toBe('off')
    expect(seasonOverride('?snow=1')).toBe('christmas')
    expect(seasonOverride('?season=nonsense')).toBeNull()
    expect(seasonOverride('?snow=0')).toBe('off')
    expect(seasonOverride('?snow=2')).toBeNull()
    expect(seasonOverride('')).toBeNull()
  })

  it('wins over the calendar, and off silences an in-season date', () => {
    const june = new Date(2026, 5, 15)
    const december = new Date(2026, 11, 24)
    expect(activeSeason(june, 'easter')).toBe('easter')
    expect(activeSeason(december, 'off')).toBeNull()
    expect(activeSeason(december, seasonOverride('?season=valentine'))).toBe('valentine')
  })
})
