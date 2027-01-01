import { PLAYER_PHOTOS } from '../data/playerPhotos'
import { PLAYERS } from '../data/players'
import { sleeperStatsToLine } from './liveProjections'
import type { StatLine } from './types'

const CACHE_KEY = 'ffls-week-actuals-v1'
const CACHE_MS = 15 * 60 * 1000
const SEASON = 2026

interface ActualsCache {
  savedAt: number
  season: number
  weeks: Record<string, Record<string, StatLine>>
}

interface StatsRow {
  player_id?: string
  team?: string
  stats?: Record<string, number>
}

let memoryWeeks: Record<string, Record<string, StatLine>> = {}
let memorySavedAt = 0
let revision = 0
let inflight: Promise<boolean> | null = null

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function readCache(): ActualsCache | null {
  try {
    const raw = storage()?.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ActualsCache
    if (!parsed?.weeks || parsed.season !== SEASON) return null
    return parsed
  } catch {
    return null
  }
}

function writeCache(): void {
  try {
    storage()?.setItem(
      CACHE_KEY,
      JSON.stringify({
        savedAt: memorySavedAt,
        season: SEASON,
        weeks: memoryWeeks,
      } satisfies ActualsCache),
    )
  } catch {
    // Actuals still apply for this session if storage is unavailable.
  }
}

export function hydrateLiveActualsFromCache(): boolean {
  const cache = readCache()
  if (!cache) return false
  memoryWeeks = cache.weeks
  memorySavedAt = cache.savedAt
  revision += 1
  return true
}

export function liveActualsRevision(): number {
  return revision
}

export function weekActualStatLine(playerId: string, week: number): StatLine | null {
  return memoryWeeks[String(week)]?.[playerId] ?? null
}

function sleeperIdFor(playerId: string, pos: string, team: string): string | null {
  if (pos === 'DST') return team
  return PLAYER_PHOTOS[playerId]?.sleeperId ?? null
}

export function mapWeekActualRows(rows: StatsRow[]): Record<string, StatLine> {
  const bySleeper = new Map<string, Record<string, number>>()
  for (const row of rows) {
    if (!row.player_id || !row.stats) continue
    bySleeper.set(String(row.player_id), row.stats)
  }
  const lines: Record<string, StatLine> = {}
  for (const player of PLAYERS) {
    const sleeperId = sleeperIdFor(player.id, player.pos, player.team)
    if (!sleeperId) continue
    const stats = bySleeper.get(sleeperId)
    if (!stats) continue
    lines[player.id] = sleeperStatsToLine(player.pos, stats)
  }
  return lines
}

async function fetchWeekStats(week: number): Promise<StatsRow[]> {
  const response = await fetch(`https://api.sleeper.app/stats/nfl/${SEASON}/${week}?season_type=regular`, {
    credentials: 'omit',
  })
  if (!response.ok) throw new Error(`Sleeper stats failed (${response.status})`)
  return (await response.json()) as StatsRow[]
}

export async function syncWeekActuals(weeks: number[], options: { force?: boolean } = {}): Promise<boolean> {
  if (!Object.keys(memoryWeeks).length) hydrateLiveActualsFromCache()
  const unique = [...new Set(weeks.map((week) => Math.min(18, Math.max(1, Math.round(week)))))]
  const stale = options.force || Date.now() - memorySavedAt > CACHE_MS
  const missing = unique.filter((week) => stale || !memoryWeeks[String(week)])
  if (missing.length === 0) return false
  if (inflight) return inflight

  inflight = (async () => {
    let changed = false
    const results = await Promise.allSettled(missing.map(async (week) => ({ week, rows: await fetchWeekStats(week) })))
    for (const result of results) {
      if (result.status !== 'fulfilled') continue
      const lines = mapWeekActualRows(result.value.rows)
      if (Object.keys(lines).length === 0) continue
      memoryWeeks[String(result.value.week)] = lines
      changed = true
    }
    if (changed) {
      memorySavedAt = Date.now()
      revision += 1
      writeCache()
    }
    return changed
  })()

  try {
    return await inflight
  } finally {
    inflight = null
  }
}
