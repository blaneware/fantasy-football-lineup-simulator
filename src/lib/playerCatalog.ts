import { PLAYER_PHOTOS } from '../data/playerPhotos'
import { bumpPlayerCatalog, PLAYERS, reindexPlayers } from '../data/players'
import { TEAM_IDS } from '../data/teams'
import { emptyStats } from './scoring'
import { rebuildNameIndex } from './names'
import { recordDepthChartFromCatalog } from './depthChart'
import { hubCurrentWeek } from './nflSchedule'
import { rebuildOcrIndex } from './rosterOcrMatch'
import type { Player, Position, StatLine, Volatility } from './types'

const SLEEPER_PLAYERS = 'https://api.sleeper.app/v1/players/nfl'
const CACHE_KEY = 'ffls-player-catalog-v2'
const RELEASED_TEAM = 'FA'
const SKILL_POS = new Set<Position>(['QB', 'RB', 'WR', 'TE', 'K'])
const SIGMA: Record<Volatility, number> = {
  steady: 0.24,
  balanced: 0.32,
  volatile: 0.42,
}

export interface SleeperCatalogPlayer {
  player_id?: string
  full_name?: string | null
  first_name?: string | null
  last_name?: string | null
  team?: string | null
  position?: string | null
  fantasy_positions?: string[] | null
  espn_id?: string | number | null
  search_rank?: number | null
  status?: string | null
  active?: boolean | null
  injury_status?: string | null
  injury_body_part?: string | null
  injury_notes?: string | null
  depth_chart_order?: number | null
  age?: number | null
  years_exp?: number | null
}

const RETIRED_NAMES = new Set(['ben roethlisberger', 'eric ebron'])

interface CatalogCache {
  savedAt: number
  teams: Record<string, string>
  photos: Record<string, { espnId?: string; sleeperId: string }>
  released?: string[]
  practiceSquad?: string[]
}

interface ProjectionRow {
  player_id?: string
  stats?: Record<string, number>
}

let memoryCatalog: Record<string, SleeperCatalogPlayer> | null = null
let catalogPromise: Promise<Record<string, SleeperCatalogPlayer>> | null = null
const releasedIds = new Set<string>()
const practiceSquadIds = new Set<string>()

export function isPlayerReleased(playerId: string): boolean {
  if (releasedIds.has(playerId)) return true
  return PLAYERS.some((player) => player.id === playerId && player.team === RELEASED_TEAM)
}

export function isPracticeSquad(playerId: string): boolean {
  return practiceSquadIds.has(playerId)
}

export function isReleasedRemote(remote: SleeperCatalogPlayer): boolean {
  return remote.team == null || remote.team === '' || remote.active === false
}

function teamAbbr(raw: string | null | undefined): string | null {
  const value = String(raw ?? '').toUpperCase()
  if (value === 'WSH' || value === 'WAS') return 'WAS'
  if (value === 'JAC' || value === 'JAX') return 'JAX'
  if (value === 'LA' || value === 'LAR') return 'LAR'
  return TEAM_IDS.includes(value) ? value : null
}

function sleeperName(player: SleeperCatalogPlayer): string {
  return player.full_name || `${player.first_name ?? ''} ${player.last_name ?? ''}`.trim()
}

function slug(name: string, team: string): string {
  return `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${team.toLowerCase()}`
}

function num(value: unknown, digits = 2): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  const factor = 10 ** digits
  return Math.round(n * factor) / factor
}

function projectionStats(pos: Position, stats: Record<string, number> = {}): Partial<StatLine> {
  if (pos === 'QB') {
    return {
      passYds: num(stats.pass_yd, 0),
      passTD: num(stats.pass_td),
      passINT: num(stats.pass_int),
      rushYds: num(stats.rush_yd, 0),
      rushTD: num(stats.rush_td),
      fum: num(stats.fum_lost ?? stats.fum ?? 0.18),
    }
  }
  if (pos === 'RB') {
    return {
      rushYds: num(stats.rush_yd, 0),
      rushTD: num(stats.rush_td),
      rec: num(stats.rec),
      recYds: num(stats.rec_yd, 0),
      recTD: num(stats.rec_td),
      fum: num(stats.fum_lost ?? stats.fum ?? 0.08),
    }
  }
  if (pos === 'WR' || pos === 'TE') {
    return {
      rec: num(stats.rec),
      recYds: num(stats.rec_yd, 0),
      recTD: num(stats.rec_td),
      rushYds: num(stats.rush_yd, 0),
      fum: num(stats.fum_lost ?? stats.fum ?? (pos === 'TE' ? 0.03 : 0.04)),
    }
  }
  const made = num(stats.fgm)
  const att = num(stats.fga)
  return {
    fgShort: num((stats.fgm_0_19 ?? 0) + (stats.fgm_20_29 ?? 0) + (stats.fgm_30_39 ?? 0)),
    fgMid: num(stats.fgm_40_49),
    fgLong: num(stats.fgm_50p),
    xp: num(stats.xpm),
    fgMiss: num(Math.max(0, att - made) || 0.22),
  }
}

function volatilityFor(pos: Position, stats: Partial<StatLine>): Volatility {
  if (pos === 'K') return 'volatile'
  if (pos === 'QB' && (stats.rushYds ?? 0) >= 28) return 'volatile'
  if (pos === 'WR' && (stats.rec ?? 0) < 2.4) return 'volatile'
  return 'balanced'
}

function rebuildIndexes() {
  reindexPlayers()
  rebuildNameIndex()
  rebuildOcrIndex()
  bumpPlayerCatalog()
}

function readCache(): CatalogCache | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CatalogCache
    if (!parsed?.savedAt || !parsed.teams) return null
    return parsed
  } catch {
    return null
  }
}

function writeCache(cache: CatalogCache) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    // Slim team/photo cache is optional.
  }
}

function applyTeamAndPhotoUpdates(
  teams: Record<string, string>,
  photos: Record<string, { espnId?: string; sleeperId: string }>,
  released: Iterable<string> = [],
  practiceSquad: Iterable<string> = [],
) {
  let changed = false
  releasedIds.clear()
  for (const id of released) releasedIds.add(id)
  practiceSquadIds.clear()
  for (const id of practiceSquad) practiceSquadIds.add(id)
  for (const player of PLAYERS) {
    const nextTeam = teams[player.id]
    if (nextTeam === RELEASED_TEAM) {
      releasedIds.add(player.id)
      if (player.team !== RELEASED_TEAM) {
        player.team = RELEASED_TEAM
        changed = true
      }
    } else if (nextTeam && nextTeam !== player.team && TEAM_IDS.includes(nextTeam)) {
      releasedIds.delete(player.id)
      player.team = nextTeam
      changed = true
    } else if (nextTeam && TEAM_IDS.includes(nextTeam)) {
      releasedIds.delete(player.id)
    }
    const photo = photos[player.id]
    if (photo?.sleeperId) {
      const current = PLAYER_PHOTOS[player.id]
      if (!current || current.sleeperId !== photo.sleeperId || current.espnId !== photo.espnId) {
        PLAYER_PHOTOS[player.id] = {
          sleeperId: photo.sleeperId,
          ...(photo.espnId ? { espnId: photo.espnId } : current?.espnId ? { espnId: current.espnId } : {}),
        }
        changed = true
      }
    }
  }
  if (changed || releasedIds.size > 0 || practiceSquadIds.size > 0) rebuildIndexes()
  return changed
}

export function hydratePlayerCatalogFromCache(): boolean {
  const cache = readCache()
  if (!cache) return false
  return applyTeamAndPhotoUpdates(cache.teams, cache.photos ?? {}, cache.released ?? [], cache.practiceSquad ?? [])
}

export async function loadSleeperCatalog(): Promise<Record<string, SleeperCatalogPlayer>> {
  if (memoryCatalog) return memoryCatalog
  if (catalogPromise) return catalogPromise
  catalogPromise = fetch(SLEEPER_PLAYERS)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Sleeper player catalog failed (${response.status})`)
      const payload = (await response.json()) as Record<string, SleeperCatalogPlayer>
      memoryCatalog = payload
      recordDepthChartFromCatalog(payload)
      return payload
    })
    .finally(() => {
      catalogPromise = null
    })
  return catalogPromise
}

function indexLocalPlayers() {
  const bySleeper = new Map<string, Player>()
  const byName = new Map<string, Player[]>()
  for (const player of PLAYERS) {
    const sleeperId = PLAYER_PHOTOS[player.id]?.sleeperId
    if (sleeperId) bySleeper.set(sleeperId, player)
    const key = player.name.toLowerCase()
    const list = byName.get(key) ?? []
    list.push(player)
    byName.set(key, list)
  }
  return { bySleeper, byName }
}

async function loadWeekProjections(week: number): Promise<Map<string, Record<string, number>>> {
  const url = `https://api.sleeper.app/projections/nfl/2026/${week}?season_type=regular&position[]=QB&position[]=RB&position[]=WR&position[]=TE&position[]=K`
  const response = await fetch(url)
  if (!response.ok) return new Map()
  const rows = (await response.json()) as ProjectionRow[]
  const map = new Map<string, Record<string, number>>()
  for (const row of rows) {
    if (row.player_id && row.stats) map.set(String(row.player_id), row.stats)
  }
  return map
}

function projectionPoints(stats: Record<string, number> | undefined): number | null {
  if (!stats) return null
  const pts = Number(stats.pts_ppr ?? stats.pts_half_ppr ?? stats.pts_std)
  return Number.isFinite(pts) ? pts : null
}

export function isEligibleLiveAddition(
  remote: SleeperCatalogPlayer,
  options: { projectionPts?: number | null; projectionsAvailable?: boolean } = {},
): boolean {
  const pos = remote.position as Position
  const team = teamAbbr(remote.team)
  const name = sleeperName(remote)
  const rank = remote.search_rank == null ? NaN : Number(remote.search_rank)
  if (!name || !team || !SKILL_POS.has(pos)) return false
  if (RETIRED_NAMES.has(name.toLowerCase())) return false
  if (remote.active !== true) return false
  if (!remote.status || remote.status === 'Retired' || remote.status === 'Inactive') return false
  if (!Number.isFinite(rank) || rank <= 0 || rank > 220) return false
  const age = Number(remote.age) || 0
  const depth = remote.depth_chart_order
  if (age >= 38 && depth == null) return false
  if ((remote.years_exp ?? 0) >= 16 && depth == null) return false
  const pts = options.projectionPts
  if (pts != null && pts <= 0) return false
  if (options.projectionsAvailable && pts == null && depth == null) return false
  if (!options.projectionsAvailable && depth == null) return false
  return true
}

function addMissingPlayers(
  catalog: Record<string, SleeperCatalogPlayer>,
  projections: Map<string, Record<string, number>>,
) {
  const { bySleeper } = indexLocalPlayers()
  const usedIds = new Set(PLAYERS.map((player) => player.id))
  const usedNames = new Set(PLAYERS.map((player) => player.name.toLowerCase()))
  const additions: Player[] = []
  const projectionsAvailable = projections.size > 0

  const candidates = Object.entries(catalog)
    .map(([id, remote]) => ({
      id,
      remote,
      rank: remote.search_rank == null ? 999999 : Number(remote.search_rank),
      projectionPts: projectionPoints(projections.get(id)),
    }))
    .filter(({ id, remote, projectionPts }) => {
      if (bySleeper.has(id)) return false
      if (usedNames.has(sleeperName(remote).toLowerCase())) return false
      return isEligibleLiveAddition(remote, { projectionPts, projectionsAvailable })
    })
    .sort((a, b) => a.rank - b.rank)

  for (const { id, remote } of candidates) {
    if (PLAYERS.length + additions.length >= 530) break
    const pos = remote.position as Position
    const team = teamAbbr(remote.team)
    const name = sleeperName(remote)
    if (!team || !name) continue
    let playerId = slug(name, team)
    if (usedIds.has(playerId)) playerId = `${playerId}-${id}`
    const stats = { ...emptyStats(), ...projectionStats(pos, projections.get(id) ?? {}) }
    const volatility = volatilityFor(pos, stats)
    additions.push({
      id: playerId,
      name,
      team,
      pos,
      stats,
      volatility,
      sigma: SIGMA[volatility],
    })
    PLAYER_PHOTOS[playerId] = {
      sleeperId: id,
      ...(remote.espn_id ? { espnId: String(remote.espn_id) } : {}),
    }
    usedIds.add(playerId)
    usedNames.add(name.toLowerCase())
  }

  if (additions.length > 0) {
    PLAYERS.push(...additions)
    rebuildIndexes()
  }
  return additions.length
}

export async function syncPlayerCatalog(): Promise<{ updated: boolean; added: number; source: 'live' | 'cache' | 'snapshot' }> {
  hydratePlayerCatalogFromCache()

  let catalog: Record<string, SleeperCatalogPlayer>
  try {
    catalog = await loadSleeperCatalog()
  } catch {
    return { updated: false, added: 0, source: readCache() ? 'cache' : 'snapshot' }
  }

  recordDepthChartFromCatalog(catalog)
  const { teams, photos, released, practiceSquad } = rosterUpdatesFromCatalog(catalog)
  const updated = applyTeamAndPhotoUpdates(teams, photos, released, practiceSquad)
  const week = hubCurrentWeek()
  let projections = new Map<string, Record<string, number>>()
  try {
    projections = await loadWeekProjections(week)
  } catch {
    projections = new Map()
  }
  const added = addMissingPlayers(catalog, projections)
  writeCache({ savedAt: Date.now(), teams, photos, released, practiceSquad })
  return { updated: updated || added > 0, added, source: 'live' }
}

export function rosterUpdatesFromCatalog(catalog: Record<string, SleeperCatalogPlayer>): {
  teams: Record<string, string>
  photos: Record<string, { espnId?: string; sleeperId: string }>
  released: string[]
  practiceSquad: string[]
} {
  const { bySleeper, byName } = indexLocalPlayers()
  const teams: Record<string, string> = {}
  const photos: Record<string, { espnId?: string; sleeperId: string }> = {}
  const released: string[] = []
  const practiceSquad: string[] = []

  for (const [sleeperId, remote] of Object.entries(catalog)) {
    const name = sleeperName(remote)
    const team = teamAbbr(remote.team)
    const named = name ? byName.get(name.toLowerCase()) ?? [] : []
    const photoMatch = named.find((player) => PLAYER_PHOTOS[player.id]?.sleeperId === sleeperId)
    const local =
      bySleeper.get(sleeperId) ??
      photoMatch ??
      (name && team
        ? named.find((player) => player.pos === remote.position && player.team === team)
        : undefined)
    if (!local || local.pos === 'DST') continue
    if (isReleasedRemote(remote)) {
      teams[local.id] = RELEASED_TEAM
      released.push(local.id)
    } else if (team) {
      teams[local.id] = team
    }
    if (remote.status === 'Practice Squad') practiceSquad.push(local.id)
    photos[local.id] = {
      sleeperId,
      ...(remote.espn_id ? { espnId: String(remote.espn_id) } : PLAYER_PHOTOS[local.id]?.espnId ? { espnId: PLAYER_PHOTOS[local.id].espnId } : {}),
    }
  }

  return { teams, photos, released, practiceSquad }
}

export function applySleeperRoster(catalog: Record<string, SleeperCatalogPlayer>): boolean {
  recordDepthChartFromCatalog(catalog)
  const { teams, photos, released, practiceSquad } = rosterUpdatesFromCatalog(catalog)
  return applyTeamAndPhotoUpdates(teams, photos, released, practiceSquad)
}
