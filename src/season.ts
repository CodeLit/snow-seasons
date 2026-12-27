export const SEASONS = ['christmas', 'halloween', 'valentine', 'easter', 'carnaval'] as const
export type Season = (typeof SEASONS)[number]
export type SeasonOverride = Season | 'off' | null
/** The seasons allowed by date: only these, or all but the listed ones. */
export type SeasonList = Season[] | { except: Season[] }

/** The names a `seasons` option allows; an unknown name is reported and ignored. */
export const allowedSeasons = (list?: SeasonList): readonly Season[] => {
  if (!list) return SEASONS
  const names: string[] = Array.isArray(list) ? list : list.except
  const unknown = names.filter((name) => !SEASONS.includes(name as Season))
  if (unknown.length) console.warn(`snow-seasons: unknown season in \`seasons\`: ${unknown.join(', ')}`)
  return SEASONS.filter((name) => names.includes(name) === Array.isArray(list))
}

// Inclusive windows as month * 100 + day; from > to crosses the year end. Easter and carnaval move, so they are computed.
const FIXED = {
  christmas: [1220, 107],
  halloween: [1025, 1101],
  valentine: [210, 214]
} as const

// Gregorian Easter Sunday (the anonymous algorithm, Meeus/Jones/Butcher).
export const easterSunday = (year: number): { month: number; day: number } => {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const sum = h + l - 7 * m + 114
  return { month: Math.floor(sum / 31), day: (sum % 31) + 1 }
}

const DAY_MS = 86_400_000

// UTC arithmetic on the local calendar date, so a DST change never moves a day.
const daysFromEaster = (date: Date): number => {
  const { month, day } = easterSunday(date.getFullYear())
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((today - Date.UTC(date.getFullYear(), month - 1, day)) / DAY_MS)
}

/** `?season=<id>|off`; `?snow=1` is the short spelling of christmas, `?snow=0` of off. */
export const seasonOverride = (search: string): SeasonOverride => {
  const params = new URLSearchParams(search)
  const season = params.get('season')
  if (season === 'off' || SEASONS.includes(season as Season)) return season as SeasonOverride
  const snow = params.get('snow')
  return snow === '1' ? 'christmas' : snow === '0' ? 'off' : null
}

/**
 * The season a local date falls in, or null. An override wins over the calendar and over `allowed`.
 * Overlaps resolve carnaval, easter, valentine, halloween, christmas; a season outside `allowed` steps aside for the next one that matches.
 */
export const activeSeason = (date: Date, override: SeasonOverride = null, allowed: readonly Season[] = SEASONS): Season | null => {
  if (override) return override === 'off' ? null : override
  const fromEaster = daysFromEaster(date)
  const md = (date.getMonth() + 1) * 100 + date.getDate()
  const fixed = (name: keyof typeof FIXED) => {
    const [from, to] = FIXED[name]
    return from <= to ? md >= from && md <= to : md >= from || md <= to
  }
  const on: Record<Season, boolean> = {
    // Saturday before carnaval to Ash Wednesday.
    carnaval: fromEaster >= -50 && fromEaster <= -46,
    // Good Friday to Easter Monday.
    easter: fromEaster >= -2 && fromEaster <= 1,
    valentine: fixed('valentine'),
    halloween: fixed('halloween'),
    christmas: fixed('christmas')
  }
  return (['carnaval', 'easter', 'valentine', 'halloween', 'christmas'] as const).find((name) => on[name] && allowed.includes(name)) ?? null
}
