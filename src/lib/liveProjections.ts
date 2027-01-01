import { PLAYER_PHOTOS } from '../data/playerPhotos'
import { PLAYERS } from '../data/players'
import { emptyStats } from './scoring'
import type { Player, Position, StatLine } from './types'

const CACHE_KEY = 'ffls-week-projections-v4'
const CACHE_MS = 30 * 60 * 1000
const SEASON = 2026

export const LIVE_PROJECTION_SOURCE = 'Equal blend of Sleeper/Rotowire and ESPN weekly projections'
export const PROJECTION_BLEND_WEIGHTS = { sleeper: 0.5, espn: 0.5 } as const

const ESPN_TEAM: Record<number, string> = {
  1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET',
  9: 'GB', 10: 'TEN', 11: 'IND', 12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN',
  17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT', 24: 'LAC',
  25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WAS', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU',
}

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
  sleeperWeeks?: Record<string, Record<string, StatLine>>
  espnWeeks?: Record<string, Record<string, StatLine>>
  updatedAt: Record<string, number>
  sources: Record<string, string[]>
  source: string
}

export interface ProjectionFeedStatus {
  sources: string[]
  updatedAt: number | null
  weights: typeof PROJECTION_BLEND_WEIGHTS
  label: string
}

let memoryWeeks: Record<string, Record<string, StatLine>> = {}
let memorySleeperWeeks: Record<string, Record<string, StatLine>> = {}
let memoryEspnWeeks: Record<string, Record<string, StatLine>> = {}
let memoryUpdatedAt: Record<string, number> = {}
let memorySources: Record<string, string[]> = {}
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

function espnStat(stats: Record<string, number>, id: number): number {
  return num(stats[String(id)] ?? 0)
}

export function espnStatsToLine(pos: Position, stats: Record<string, number> = {}): StatLine {
  const line = emptyStats()
  if (pos === 'QB') {
    line.passYds = espnStat(stats, 3)
    line.passTD = espnStat(stats, 4)
    line.passINT = espnStat(stats, 20)
    line.rushYds = espnStat(stats, 24)
    line.rushTD = espnStat(stats, 25)
    line.fum = espnStat(stats, 72)
    return line
  }
  if (pos === 'RB' || pos === 'WR' || pos === 'TE') {
    line.rushYds = espnStat(stats, 24)
    line.rushTD = espnStat(stats, 25)
    line.rec = espnStat(stats, 53)
    line.recYds = espnStat(stats, 42)
    line.recTD = espnStat(stats, 43)
    line.fum = espnStat(stats, 72)
    return line
  }
  if (pos === 'K') {
    line.fgShort = espnStat(stats, 80)
    line.fgMid = espnStat(stats, 77)
    line.fgLong = espnStat(stats, 74)
    line.xp = espnStat(stats, 86)
    line.fgMiss = espnStat(stats, 85)
    return line
  }
  line.sacks = espnStat(stats, 99)
  line.dstInt = espnStat(stats, 95)
  line.dstFR = espnStat(stats, 96)
  line.dstTD = espnStat(stats, 94)
  line.ptsAllowed = espnStat(stats, 120)
  line.yardsAllowed = espnStat(stats, 127)
  return line
}

function blendStatLines(left: StatLine | null, right: StatLine | null): StatLine | null {
  if (left && right) {
    const next = emptyStats()
    ;(Object.keys(next) as (keyof StatLine)[]).forEach((key) => {
      next[key] = left[key] * PROJECTION_BLEND_WEIGHTS.sleeper + right[key] * PROJECTION_BLEND_WEIGHTS.espn
    })
    return next
  }
  return left ?? right
}

function lineHasValue(line: StatLine): boolean {
  return Object.values(line).some((value) => value !== 0)
}

function sleeperIdFor(player: Player): string | null {
  if (player.pos === 'DST') return player.team
  return PLAYER_PHOTOS[player.id]?.sleeperId ?? null
}

function hasUsableProjection(stats: Record<string, number> | undefined): boolean {
  if (!stats) return false
  const pts = Number(stats.pts_ppr ?? stats.pts_half_ppr ?? stats.pts_std)
  return Number.isFinite(pts) && pts >= 0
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
        sleeperWeeks: memorySleeperWeeks,
        espnWeeks: memoryEspnWeeks,
        updatedAt: memoryUpdatedAt,
        sources: memorySources,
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
  memorySleeperWeeks = cache.sleeperWeeks ?? {}
  memoryEspnWeeks = cache.espnWeeks ?? {}
  memoryUpdatedAt = cache.updatedAt ?? {}
  memorySources = cache.sources ?? {}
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

export function projectionFeedStatus(week: number): ProjectionFeedStatus {
  const sources = memorySources[String(week)] ?? []
  const updatedAt = liveProjectionUpdatedAt(week)
  const label =
    sources.length === 2
      ? 'Sleeper/Rotowire + ESPN, equal blend'
      : sources.length === 1
        ? sources[0] === 'espn'
          ? 'ESPN weekly projections'
          : 'Sleeper/Rotowire weekly projections'
        : 'Waiting on live projections'
  return { sources, updatedAt, weights: PROJECTION_BLEND_WEIGHTS, label }
}

export function weekStatLine(playerId: string, week: number): StatLine | null {
  return memoryWeeks[String(week)]?.[playerId] ?? null
}

export function weekSourceStatLines(playerId: string, week: number): { sleeper: StatLine | null; espn: StatLine | null } {
  return {
    sleeper: memorySleeperWeeks[String(week)]?.[playerId] ?? null,
    espn: memoryEspnWeeks[String(week)]?.[playerId] ?? null,
  }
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

interface EspnPlayerRow {
  player?: {
    id?: number
    fullName?: string
    defaultPositionId?: number
    proTeamId?: number
    stats?: Array<{
      seasonId?: number
      scoringPeriodId?: number
      statSourceId?: number
      statSplitTypeId?: number
      stats?: Record<string, number>
      appliedTotal?: number
    }>
  }
}

async function fetchEspnWeek(week: number): Promise<Record<string, StatLine>> {
  const byEspn = new Map<string, Player>()
  const byTeamDst = new Map<string, Player>()
  for (const player of PLAYERS) {
    if (player.pos === 'DST') byTeamDst.set(player.team, player)
    const espnId = PLAYER_PHOTOS[player.id]?.espnId
    if (espnId) byEspn.set(espnId, player)
  }

  const lines: Record<string, StatLine> = {}
  for (const offset of [0, 400, 800]) {
    const filter = {
      players: {
        limit: 400,
        offset,
        sortPercOwned: { sortPriority: 1, sortAsc: false },
        filterStatsForSourceIds: { value: [1] },
      },
    }
    const response = await fetch(
      `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leaguedefaults/3?scoringPeriodId=${week}&view=kona_player_info`,
      {
        credentials: 'omit',
        headers: {
          Accept: 'application/json',
          'X-Fantasy-Filter': JSON.stringify(filter),
        },
      },
    )
    if (!response.ok) throw new Error(`ESPN projections failed (${response.status})`)
    const payload = (await response.json()) as { players?: EspnPlayerRow[] }
    const rows = payload.players ?? []
    if (rows.length === 0) break
    for (const row of rows) {
      const remote = row.player
      if (!remote) continue
      const weekly = (remote.stats ?? []).find(
        (stat) =>
          stat.seasonId === SEASON &&
          stat.scoringPeriodId === week &&
          stat.statSourceId === 1 &&
          (stat.statSplitTypeId === 1 || stat.statSplitTypeId == null),
      )
      if (!weekly?.stats) continue
      if (!Number.isFinite(Number(weekly.appliedTotal))) continue
      const local =
        remote.defaultPositionId === 16
          ? byTeamDst.get(ESPN_TEAM[remote.proTeamId ?? -1] ?? '')
          : byEspn.get(String(remote.id ?? ''))
      if (!local) continue
      const line = espnStatsToLine(local.pos, weekly.stats)
      if (!lineHasValue(line) && Number(weekly.appliedTotal) > 0) continue
      lines[local.id] = line
    }
    if (rows.length < 400) break
  }
  return lines
}

function blendWeekLines(
  sleeperLines: Record<string, StatLine>,
  espnLines: Record<string, StatLine>,
): Record<string, StatLine> {
  const ids = new Set([...Object.keys(sleeperLines), ...Object.keys(espnLines)])
  const blended: Record<string, StatLine> = {}
  for (const id of ids) {
    const line = blendStatLines(sleeperLines[id] ?? null, espnLines[id] ?? null)
    if (line) blended[id] = line
  }
  return blended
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
    const results = await Promise.allSettled(
      missing.map(async (week) => {
        const [sleeperResult, espnResult] = await Promise.allSettled([fetchWeek(week), fetchEspnWeek(week)])
        const sleeperLines =
          sleeperResult.status === 'fulfilled' ? mapWeekRows(sleeperResult.value).lines : {}
        const sleeperUpdated =
          sleeperResult.status === 'fulfilled' ? mapWeekRows(sleeperResult.value).updatedAt : 0
        const espnLines = espnResult.status === 'fulfilled' ? espnResult.value : {}
        return { week, sleeperLines, espnLines, sleeperUpdated }
      }),
    )
    for (const result of results) {
      if (result.status !== 'fulfilled') continue
      const { week, sleeperLines, espnLines, sleeperUpdated } = result.value
      const sources = [
        ...(Object.keys(sleeperLines).length >= 50 ? ['sleeper'] : []),
        ...(Object.keys(espnLines).length >= 50 ? ['espn'] : []),
      ]
      const lines = blendWeekLines(sleeperLines, espnLines)
      if (Object.keys(lines).length < 50) continue
      memoryWeeks[String(week)] = lines
      memorySleeperWeeks[String(week)] = sleeperLines
      memoryEspnWeeks[String(week)] = espnLines
      memoryUpdatedAt[String(week)] = sleeperUpdated || Date.now()
      memorySources[String(week)] = sources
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
