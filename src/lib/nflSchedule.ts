import { TEAM_IDS } from '../data/teams'
import {
  applyLiveWeekSlate,
  clearLiveSchedule,
  fallbackMatchupFor,
} from '../data/schedule'
import type { Game, WeekMatchup } from './types'

export const ESPN_SCOREBOARD =
  'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard'
export const ESPN_SCOREBOARD_FALLBACK =
  'https://site.web.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard'

const CACHE_KEY = 'ffls-nfl-schedule-v2'
const CACHE_MS = 6 * 60 * 60 * 1000
const LAST_REGULAR_WEEK = 18

const TEAM_ALIASES: Record<string, string> = {
  WSH: 'WAS',
  JAC: 'JAX',
  LA: 'LAR',
}

/** Secondary 2026 week windows used only when the live ESPN calendar is unavailable. */
const FALLBACK_2026_WEEK_WINDOWS: Array<{ week: number; start: string; end: string }> = [
  { week: 1, start: '2026-09-06T07:00:00.000Z', end: '2026-09-16T06:59:00.000Z' },
  { week: 2, start: '2026-09-16T07:00:00.000Z', end: '2026-09-23T06:59:00.000Z' },
  { week: 3, start: '2026-09-23T07:00:00.000Z', end: '2026-09-30T06:59:00.000Z' },
  { week: 4, start: '2026-09-30T07:00:00.000Z', end: '2026-10-07T06:59:00.000Z' },
  { week: 5, start: '2026-10-07T07:00:00.000Z', end: '2026-10-14T06:59:00.000Z' },
  { week: 6, start: '2026-10-14T07:00:00.000Z', end: '2026-10-21T06:59:00.000Z' },
  { week: 7, start: '2026-10-21T07:00:00.000Z', end: '2026-10-28T06:59:00.000Z' },
  { week: 8, start: '2026-10-28T07:00:00.000Z', end: '2026-11-04T07:59:00.000Z' },
  { week: 9, start: '2026-11-04T08:00:00.000Z', end: '2026-11-11T07:59:00.000Z' },
  { week: 10, start: '2026-11-11T08:00:00.000Z', end: '2026-11-18T07:59:00.000Z' },
  { week: 11, start: '2026-11-18T08:00:00.000Z', end: '2026-11-25T07:59:00.000Z' },
  { week: 12, start: '2026-11-25T08:00:00.000Z', end: '2026-12-02T07:59:00.000Z' },
  { week: 13, start: '2026-12-02T08:00:00.000Z', end: '2026-12-09T07:59:00.000Z' },
  { week: 14, start: '2026-12-09T08:00:00.000Z', end: '2026-12-16T07:59:00.000Z' },
  { week: 15, start: '2026-12-16T08:00:00.000Z', end: '2026-12-23T07:59:00.000Z' },
  { week: 16, start: '2026-12-23T08:00:00.000Z', end: '2026-12-28T05:59:00.000Z' },
  { week: 17, start: '2026-12-28T06:00:00.000Z', end: '2027-01-06T07:59:00.000Z' },
  { week: 18, start: '2027-01-06T08:00:00.000Z', end: '2027-01-13T07:59:00.000Z' },
]

export interface ParsedScoreboard {
  seasonYear: number
  seasonType: number
  week: number
  games: Game[]
}

export interface LiveScheduleSync {
  seasonYear: number
  currentWeek: number
  source: 'live' | 'cache' | 'fallback'
  weeksApplied: number[]
}

interface ScheduleCache {
  savedAt: number
  seasonYear: number
  currentWeek: number
  weeks: Record<string, Game[]>
}

const memoryGames: Record<number, Game[]> = {}

export function rememberWeekGames(week: number, games: Game[]): void {
  memoryGames[week] = games
}

export function gameForTeam(team: string, week: number): Game | null {
  const games = memoryGames[week] ?? weekGames(week)
  return games.find((game) => game.home === team || game.away === team) ?? null
}

export function isTeamGameComplete(team: string, week: number): boolean {
  return Boolean(gameForTeam(team, week)?.completed)
}

export function formatKickoffCst(iso?: string): string | null {
  if (!iso) return null
  const stamp = Date.parse(iso)
  if (!Number.isFinite(stamp)) return null
  const label = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(stamp))
  return `${label} CST`
}

export function gameResultLabel(game: Game | null, team: string): string | null {
  if (!game?.completed) return null
  const teamScore = game.home === team ? game.homeScore : game.awayScore
  const oppScore = game.home === team ? game.awayScore : game.homeScore
  const detail = game.statusDetail && /OT/i.test(game.statusDetail) ? ' OT' : ''
  if (Number.isFinite(teamScore) && Number.isFinite(oppScore)) {
    return `Final ${teamScore}-${oppScore}${detail}`
  }
  return game.statusDetail || 'Played'
}

interface EspnCompetitor {
  homeAway?: string
  score?: string
  team?: { abbreviation?: string }
}

interface EspnEvent {
  date?: string
  competitions?: Array<{
    competitors?: EspnCompetitor[]
    date?: string
    status?: { type?: { completed?: boolean; state?: string; detail?: string; shortDetail?: string } }
  }>
}

interface EspnCalendarEntry {
  label?: string
  value?: string
  startDate?: string
  endDate?: string
  entries?: EspnCalendarEntry[]
}

interface EspnScoreboard {
  week?: { number?: number }
  season?: { type?: number; year?: number }
  events?: EspnEvent[]
  leagues?: Array<{ calendar?: EspnCalendarEntry[]; season?: { year?: number; type?: number } }>
}

export function normalizeTeamAbbr(raw: string | null | undefined): string | null {
  if (!raw) return null
  const abbr = raw.trim().toUpperCase()
  const mapped = TEAM_ALIASES[abbr] ?? abbr
  return TEAM_IDS.includes(mapped) ? mapped : null
}

export function clampRegularWeek(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(LAST_REGULAR_WEEK, Math.max(1, Math.round(value)))
}

export const HUB_SEASON_YEAR = 2026

/** Kept so older call sites still compile; the hub now follows the live NFL week. */
export function applyHubWeekFloor(week: number, _seasonYear = HUB_SEASON_YEAR): number {
  return clampRegularWeek(week)
}

export function chicagoWeekday(now = Date.now()): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short' }).format(new Date(now))
}

export function isThursdayNightKickoff(iso: string | undefined, now = Date.now()): boolean {
  if (!iso) return false
  const kickoff = Date.parse(iso)
  if (!Number.isFinite(kickoff)) return false
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short' }).format(new Date(kickoff))
  if (weekday !== 'Thu') return false
  return kickoff + 4 * 60 * 60 * 1000 > now
}

export function fallbackCurrentWeek(now = Date.now()): number {
  for (const window of FALLBACK_2026_WEEK_WINDOWS) {
    const start = Date.parse(window.start)
    const end = Date.parse(window.end)
    if (now >= start && now <= end) return window.week
  }
  if (now < Date.parse(FALLBACK_2026_WEEK_WINDOWS[0].start)) return 1
  return LAST_REGULAR_WEEK
}

export function currentWeekFromScoreboard(payload: EspnScoreboard, now = Date.now()): number {
  const seasonType = payload.season?.type ?? payload.leagues?.[0]?.season?.type ?? 2
  const weekNumber = payload.week?.number
  if (seasonType === 2 && Number.isFinite(weekNumber)) {
    return clampRegularWeek(Number(weekNumber))
  }
  if (seasonType === 1) return 1
  if (seasonType === 3 || seasonType === 4) return LAST_REGULAR_WEEK

  const calendar = payload.leagues?.[0]?.calendar ?? []
  const regular = calendar.find((entry) => entry.value === '2' || entry.label === 'Regular Season')
  for (const entry of regular?.entries ?? []) {
    const start = Date.parse(entry.startDate ?? '')
    const end = Date.parse(entry.endDate ?? '')
    const week = Number(entry.value)
    if (Number.isFinite(start) && Number.isFinite(end) && now >= start && now <= end && Number.isFinite(week)) {
      return clampRegularWeek(week)
    }
  }
  return fallbackCurrentWeek(now)
}

export function parseEspnScoreboard(payload: EspnScoreboard, fallbackWeek: number): ParsedScoreboard | null {
  const seasonYear = payload.season?.year ?? payload.leagues?.[0]?.season?.year
  const seasonType = payload.season?.type ?? payload.leagues?.[0]?.season?.type ?? 2
  const week = clampRegularWeek(payload.week?.number ?? fallbackWeek)
  if (!seasonYear || !Array.isArray(payload.events)) return null

  const games: Game[] = []
  for (const event of payload.events) {
    const competition = event.competitions?.[0]
    const competitors = competition?.competitors ?? []
    const home = competitors.find((row) => row.homeAway === 'home')
    const away = competitors.find((row) => row.homeAway === 'away')
    const homeAbbr = normalizeTeamAbbr(home?.team?.abbreviation)
    const awayAbbr = normalizeTeamAbbr(away?.team?.abbreviation)
    if (!homeAbbr || !awayAbbr || homeAbbr === awayAbbr) continue
    const status = competition?.status?.type
    const completed = Boolean(status?.completed || status?.state === 'post')
    const homeScore = Number(home?.score)
    const awayScore = Number(away?.score)
    games.push({
      week,
      away: awayAbbr,
      home: homeAbbr,
      kickoff: event.date ?? competition?.date,
      completed,
      statusDetail: status?.shortDetail || status?.detail,
      ...(Number.isFinite(homeScore) ? { homeScore } : {}),
      ...(Number.isFinite(awayScore) ? { awayScore } : {}),
    })
  }

  return { seasonYear, seasonType, week, games }
}

export function slateFromGames(week: number, games: Game[]): Record<string, WeekMatchup> | null {
  if (games.length < 13) return null
  const slate: Record<string, WeekMatchup> = {}
  const seen = new Set<string>()

  for (const game of games) {
    if (game.week !== week) continue
    if (seen.has(game.home) || seen.has(game.away)) return null
    seen.add(game.home)
    seen.add(game.away)
    slate[game.home] = { week, team: game.home, opponent: game.away, home: true, bye: false }
    slate[game.away] = { week, team: game.away, opponent: game.home, home: false, bye: false }
  }

  if (seen.size < 26) return null
  for (const team of TEAM_IDS) {
    if (!slate[team]) {
      slate[team] = { week, team, opponent: null, home: false, bye: true }
    }
  }
  return slate
}

function scoreboardUrl(seasonYear?: number, week?: number): string {
  const params = new URLSearchParams()
  if (seasonYear) params.set('dates', String(seasonYear))
  params.set('seasontype', '2')
  if (week) params.set('week', String(week))
  return `${ESPN_SCOREBOARD}?${params.toString()}`
}

function fallbackScoreboardUrl(url: string): string {
  return url.replace(ESPN_SCOREBOARD, ESPN_SCOREBOARD_FALLBACK)
}

async function readScoreboard(url: string): Promise<EspnScoreboard> {
  const fallback = fallbackScoreboardUrl(url)
  const candidates = fallback === url ? [url] : [fallback, url]
  let lastError: unknown
  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate, { credentials: 'omit' })
      if (!response.ok) throw new Error(`ESPN scoreboard failed (${response.status})`)
      return (await response.json()) as EspnScoreboard
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('ESPN scoreboard failed')
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function readCache(): ScheduleCache | null {
  try {
    const raw = storage()?.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ScheduleCache
    if (!parsed || !Number.isFinite(parsed.currentWeek) || !parsed.weeks) return null
    return parsed
  } catch {
    return null
  }
}

function writeCache(cache: ScheduleCache): void {
  try {
    storage()?.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    // Live data still applies for this session if storage is unavailable.
  }
}

function applyCachedWeeks(cache: ScheduleCache): number[] {
  const applied: number[] = []
  for (const [weekKey, games] of Object.entries(cache.weeks)) {
    const week = Number(weekKey)
    const slate = slateFromGames(week, games)
    if (!slate) continue
    applyLiveWeekSlate(week, slate)
    rememberWeekGames(week, games)
    applied.push(week)
  }
  return applied.sort((a, b) => a - b)
}

export function cachedCurrentWeek(): number | null {
  const cache = readCache()
  if (!cache) return null
  if (Date.now() - cache.savedAt > CACHE_MS) return applyHubWeekFloor(cache.currentWeek, cache.seasonYear)
  return applyHubWeekFloor(cache.currentWeek, cache.seasonYear)
}

export function hubCurrentWeek(now = Date.now()): number {
  return applyHubWeekFloor(cachedCurrentWeek() ?? fallbackCurrentWeek(now))
}

export function hydrateScheduleFromCache(): LiveScheduleSync | null {
  const cache = readCache()
  if (!cache) return null
  const weeksApplied = applyCachedWeeks(cache)
  if (weeksApplied.length === 0) return null
  return {
    seasonYear: cache.seasonYear,
    currentWeek: applyHubWeekFloor(cache.currentWeek, cache.seasonYear),
    source: 'cache',
    weeksApplied,
  }
}

export async function syncLiveNflSchedule(): Promise<LiveScheduleSync> {
  const cached = hydrateScheduleFromCache()

  try {
    const currentPayload = await readScoreboard(ESPN_SCOREBOARD)
    const espnWeek = currentWeekFromScoreboard(currentPayload)
    const seasonYear = currentPayload.season?.year ?? currentPayload.leagues?.[0]?.season?.year ?? new Date().getUTCFullYear()
    const currentWeek = applyHubWeekFloor(espnWeek, seasonYear)
    const weeks: Record<string, Game[]> = { ...(readCache()?.weeks ?? {}) }
    const weeksApplied: number[] = []

    const applyParsed = (parsed: ParsedScoreboard | null) => {
      if (!parsed) return
      const slate = slateFromGames(parsed.week, parsed.games)
      if (!slate) return
      applyLiveWeekSlate(parsed.week, slate)
      rememberWeekGames(parsed.week, parsed.games)
      weeks[String(parsed.week)] = parsed.games
      weeksApplied.push(parsed.week)
    }

    applyParsed(parseEspnScoreboard(currentPayload, espnWeek))

    const remaining = Array.from({ length: LAST_REGULAR_WEEK }, (_, index) => index + 1)
      .filter((week) => week !== espnWeek)
    const results = await Promise.allSettled(
      remaining.map(async (week) => {
        const payload = await readScoreboard(scoreboardUrl(seasonYear, week))
        return parseEspnScoreboard(payload, week)
      }),
    )
    for (const result of results) {
      if (result.status === 'fulfilled') applyParsed(result.value)
    }

    writeCache({
      savedAt: Date.now(),
      seasonYear,
      currentWeek,
      weeks,
    })

    return {
      seasonYear,
      currentWeek,
      source: 'live',
      weeksApplied: [...new Set(weeksApplied)].sort((a, b) => a - b),
    }
  } catch {
    if (cached) return cached
    clearLiveSchedule()
    return {
      seasonYear: 2026,
      currentWeek: applyHubWeekFloor(fallbackCurrentWeek(), 2026),
      source: 'fallback',
      weeksApplied: [],
    }
  }
}

const FALLBACK_KICKOFFS: Record<string, string> = {
  '17:BAL:CIN': '2027-01-01T01:15:00.000Z',
}

export function weekGames(week: number): Game[] {
  if (memoryGames[week]?.length) return memoryGames[week]
  const cached = readCache()?.weeks[String(week)]
  if (cached?.length) return cached
  return TEAM_IDS.flatMap((team) => {
    const slot = fallbackMatchupFor(team, week)
    if (slot.bye || !slot.home || !slot.opponent) return []
    const kickoff = FALLBACK_KICKOFFS[`${week}:${slot.opponent}:${team}`]
    return [{ week, away: slot.opponent, home: team, ...(kickoff ? { kickoff } : {}) }]
  })
}

export function upcomingThursdayGame(week: number, now = Date.now()): Game | null {
  return weekGames(week).find((game) => isThursdayNightKickoff(game.kickoff, now)) ?? null
}

export function fallbackWeekMatchup(team: string, week: number): WeekMatchup {
  return fallbackMatchupFor(team, week)
}
