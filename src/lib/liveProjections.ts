import { PLAYER_PHOTOS } from '../data/playerPhotos'
import { PLAYERS } from '../data/players'
import { emptyStats } from './scoring'
import type { Player, Position, StatLine } from './types'

const CACHE_KEY = 'ffls-week-projections-v1'
const CACHE_MS = 30 * 60 * 1000
const SEASON = 2026

export const LIVE_PROJECTION_SOURCE = 'Sleeper public week projections (Rotowire)'

interface ProjectionRow {
  player_id?: string
  team?: string
  stats?: Record<string, number>
  company?: string
  updated_at?: number
  week?: number
}

interface ProjectionCache {
  savedAt: number
  season: number
  weeks: Record<string, Record<string, StatLine>>
  updatedAt: Record<string, number>
  source: string
}

let memoryWeeks: Record<string, Record<string, StatLine>> = {}
let memoryUpdatedAt: Record<string, number> = {}
let memorySavedAt = 0
let revision = 0
let inflight: Promise<boolean> | null = null

function num(value: unknown, digits = 2): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  const factor = 10 ** digits
  return Math.round(n * factor) / factor
}

export function sleeperStatsToLine(pos: Position, stats: Record<string, number> = {}): StatLine {
  const line = emptyStats()
  if (pos === 'QB') {
    line.passYds = num(stats.pass_yd, 0)
    line.passTD = num(stats.pass_td)
    line.passINT = num(stats.pass_int)
    line.rushYds = num(stats.rush_yd, 0)
    line.rushTD = num(stats.rush_td)
    line.fum = num(stats.fum_lost ?? stats.fum ?? 0)
    return line
  }
  if (pos === 'RB') {
    line.rushYds = num(stats.rush_yd, 0)
    line.rushTD = num(stats.rush_td)
    line.rec = num(stats.rec)
    line.recYds = num(stats.rec_yd, 0)
    line.recTD = num(stats.rec_td)
    line.fum = num(stats.fum_lost ?? stats.fum ?? 0)
    return line
  }
  if (pos === 'WR' || pos === 'TE') {
    line.rec = num(stats.rec)
    line.recYds = num(stats.rec_yd, 0)
    line.recTD = num(stats.rec_td)
    line.rushYds = num(stats.rush_yd, 0)
    line.rushTD = num(stats.rush_td)
    line.fum = num(stats.fum_lost ?? stats.fum ?? 0)
    return line
  }
  if (pos === 'K') {
    const made = num(stats.fgm)
    const att = num(stats.fga)
    line.fgShort = num((stats.fgm_0_19 ?? 0) + (stats.fgm_20_29 ?? 0) + (stats.fgm_30_39 ?? 0))
    line.fgMid = num(stats.fgm_40_49)
    line.fgLong = num(stats.fgm_50p)
    line.xp = num(stats.xpm)
    line.fgMiss = num(Math.max(0, att - made) || ((stats.fgmiss_30_39 ?? 0) + (stats.fgmiss_40_49 ?? 0) + (stats.fgmiss_50p ?? 0)))
    return line
  }
  line.sacks = num(stats.sack)
  line.dstInt = num(stats.int)
  line.dstFR = num(stats.fum_rec)
  line.dstTD = num(stats.def_td)
  line.forcedFumbles = num(stats.ff)
  line.ptsAllowed = num(stats.pts_allow, 1)
  line.yardsAllowed = num(stats.yds_allow, 0)
  return line
}

function sleeperIdFor(player: Player): string | null {
  if (player.pos === 'DST') return player.team
  return PLAYER_PHOTOS[player.id]?.sleeperId ?? null
}

function hasUsableProjection(stats: Record<string, number> | undefined): boolean {
  if (!stats) return false
  const pts = Number(stats.pts_ppr ?? stats.pts_half_ppr ?? stats.pts_std)
  return Number.isFinite(pts) && pts > 0
}

function mapWeekRows(rows: ProjectionRow[]): { lines: Record<string, StatLine>; updatedAt: number } {
  const bySleeper = new Map<string, ProjectionRow>()
  let updatedAt = 0
  for (const row of rows) {
    if (!row.player_id || !hasUsableProjection(row.stats)) continue
    bySleeper.set(String(row.player_id), row)
    if (row.updated_at && row.updated_at > updatedAt) updatedAt = row.updated_at
  }

  const lines: Record<string, StatLine> = {}
  for (const player of PLAYERS) {
    const sleeperId = sleeperIdFor(player)
    if (!sleeperId) continue
    const row = bySleeper.get(sleeperId)
    if (!row?.stats) continue
    const pts = Number(row.stats.pts_ppr ?? row.stats.pts_half_ppr ?? row.stats.pts_std)
    if (Number.isFinite(pts) && pts <= 0) continue
    lines[player.id] = sleeperStatsToLine(player.pos, row.stats)
  }
  return { lines, updatedAt }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function readCache(): ProjectionCache | null {
  try {
    const raw = storage()?.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ProjectionCache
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
        updatedAt: memoryUpdatedAt,
        source: LIVE_PROJECTION_SOURCE,
      } satisfies ProjectionCache),
    )
  } catch {
    // Live projections still apply for this session if storage is unavailable.
  }
}

export function hydrateLiveProjectionsFromCache(): boolean {
  const cache = readCache()
  if (!cache) return false
  memoryWeeks = cache.weeks
  memoryUpdatedAt = cache.updatedAt ?? {}
  memorySavedAt = cache.savedAt
  revision += 1
  return true
}

export function liveProjectionRevision(): number {
  return revision
}

export function liveProjectionUpdatedAt(week: number): number | null {
  const value = memoryUpdatedAt[String(week)]
  return Number.isFinite(value) ? value : null
}

export function weekStatLine(playerId: string, week: number): StatLine | null {
  return memoryWeeks[String(week)]?.[playerId] ?? null
}

export function hasLiveWeekProjections(week: number): boolean {
  const lines = memoryWeeks[String(week)]
  return Boolean(lines && Object.keys(lines).length >= 50)
}

async function fetchWeek(week: number): Promise<ProjectionRow[]> {
  const url =
    `https://api.sleeper.app/projections/nfl/${SEASON}/${week}` +
    '?season_type=regular&position[]=QB&position[]=RB&position[]=WR&position[]=TE&position[]=K&position[]=DEF'
  const response = await fetch(url, { credentials: 'omit' })
  if (!response.ok) throw new Error(`Sleeper projections failed (${response.status})`)
  return (await response.json()) as ProjectionRow[]
}

export async function syncWeekProjections(weeks: number[], options: { force?: boolean } = {}): Promise<boolean> {
  if (!Object.keys(memoryWeeks).length) hydrateLiveProjectionsFromCache()
  const unique = [...new Set(weeks.map((week) => Math.min(18, Math.max(1, Math.round(week)))))]
  const stale = options.force || Date.now() - memorySavedAt > CACHE_MS
  const missing = unique.filter((week) => stale || !hasLiveWeekProjections(week))
  if (missing.length === 0) return false

  if (inflight) return inflight
  inflight = (async () => {
    let changed = false
    const results = await Promise.allSettled(missing.map(async (week) => ({ week, rows: await fetchWeek(week) })))
    for (const result of results) {
      if (result.status !== 'fulfilled') continue
      const mapped = mapWeekRows(result.value.rows)
      if (Object.keys(mapped.lines).length < 50) continue
      memoryWeeks[String(result.value.week)] = mapped.lines
      memoryUpdatedAt[String(result.value.week)] = mapped.updatedAt || Date.now()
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
