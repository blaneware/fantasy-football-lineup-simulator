import { clampSlots, DEFAULT_SLOTS, SLOT_LIMITS, SLOT_TYPES } from './lineup'
import { matchPlayer } from './names'
import { scoringFromReceptions } from './importLineup'
import type { Player, ScoringSettings, SlotCounts, SlotType } from './types'

const ESPN_HOST = 'https://lm-api-reads.fantasy.espn.com'

const ESPN_PRO_TEAMS: Record<number, string> = {
  1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET',
  9: 'GB', 10: 'TEN', 11: 'IND', 12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN',
  17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT', 24: 'LAC',
  25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WAS', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU',
}

const ESPN_POS: Record<number, Player['pos']> = {
  1: 'QB',
  2: 'RB',
  3: 'WR',
  4: 'TE',
  5: 'K',
  16: 'DST',
}

export interface EspnTeam {
  id: number
  name: string
  starters: Player[]
  bench: Player[]
  unmatched: string[]
}

export interface EspnLeagueImport {
  season: string
  leagueId: string
  name: string
  slots: SlotCounts
  scoring: ScoringSettings
  teams: EspnTeam[]
  preferredTeamId?: number
}

export interface EspnLeagueRef {
  leagueId: string
  seasonId?: string
  teamId?: number
}

export type EspnImportErrorKind = 'invalid' | 'private' | 'unavailable' | 'not-found' | 'proxy' | 'other'

export class EspnImportError extends Error {
  kind: EspnImportErrorKind

  constructor(kind: EspnImportErrorKind, message: string) {
    super(message)
    this.name = 'EspnImportError'
    this.kind = kind
  }
}

interface EspnPlayer {
  fullName?: string
  firstName?: string
  lastName?: string
  defaultPositionId?: number
  proTeamId?: number
}

interface EspnEntry {
  lineupSlotId?: number
  playerId?: number
  playerPoolEntry?: { player?: EspnPlayer }
}

interface EspnApiTeam {
  id: number
  name?: string
  abbrev?: string
  roster?: { entries?: EspnEntry[] }
}

interface EspnApiLeague {
  id?: number
  seasonId?: number
  settings?: {
    name?: string
    rosterSettings?: { lineupSlotCounts?: Record<string, number> }
    scoringSettings?: { scoringItems?: { statId?: number; points?: number }[] }
  }
  teams?: EspnApiTeam[]
  messages?: string[]
  details?: { type?: string; message?: string }[]
}

function leagueUrl(season: string, leagueId: string): string {
  return `${ESPN_HOST}/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${leagueId}?view=mRoster&view=mTeam&view=mSettings`
}

function isPrivateStatus(payload: EspnApiLeague | null, status: number): boolean {
  const detail = payload?.details?.[0]?.type
  return status === 401 || status === 403 || detail === 'AUTH_LEAGUE_NOT_VISIBLE'
}

function espnFailure(payload: EspnApiLeague | null, status: number): EspnImportError {
  if (isPrivateStatus(payload, status)) {
    return new EspnImportError('private', 'ESPN blocked a public lookup for this league.')
  }
  if (status === 404) {
    return new EspnImportError('not-found', 'ESPN could not find that league.')
  }
  return new EspnImportError('other', payload?.messages?.[0] || `ESPN request failed (${status}).`)
}

function isNetworkFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return /Failed to fetch|NetworkError|Load failed|network|CORS/i.test(error.message)
}

function queryValue(params: URLSearchParams, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = params.get(key)?.trim()
    if (value) return value
  }
  return undefined
}

function refFromParams(params: URLSearchParams): EspnLeagueRef | null {
  const leagueId = queryValue(params, ['leagueId', 'leagueid', 'league_id'])
  if (!leagueId || !/^\d{1,12}$/.test(leagueId)) return null
  const seasonRaw = queryValue(params, ['seasonId', 'seasonid', 'season_id', 'season'])
  const teamRaw = queryValue(params, ['teamId', 'teamid', 'team_id'])
  const seasonId = seasonRaw && /^20\d{2}$/.test(seasonRaw) ? seasonRaw : undefined
  const teamId = teamRaw && /^\d{1,4}$/.test(teamRaw) ? Number(teamRaw) : undefined
  return { leagueId, seasonId, teamId }
}

export function parseEspnLeagueInput(raw: string): EspnLeagueRef {
  const text = raw.trim()
  if (!text) {
    throw new EspnImportError('invalid', 'Paste your ESPN league URL or enter the numeric League ID.')
  }
  if (/^\d{1,12}$/.test(text)) return { leagueId: text }

  const candidates = [text]
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text) && /espn\.com|[?&]leagueId=/i.test(text)) {
    candidates.push(text.startsWith('//') ? `https:${text}` : `https://${text.replace(/^\/+/, '')}`)
  }

  for (const candidate of candidates) {
    try {
      const url = new URL(candidate)
      const fromQuery = refFromParams(url.searchParams)
      if (fromQuery) return fromQuery
      const hashQuery = url.hash.includes('?') ? url.hash.slice(url.hash.indexOf('?') + 1) : url.hash.replace(/^#/, '')
      if (hashQuery.includes('=')) {
        const fromHash = refFromParams(new URLSearchParams(hashQuery))
        if (fromHash) return fromHash
      }
    } catch {
      // Try query-string parsing below.
    }
  }

  const query = text.includes('?') ? text.slice(text.indexOf('?') + 1) : text
  if (query.includes('=')) {
    const fromQuery = refFromParams(new URLSearchParams(query.replace(/^[?#]/, '')))
    if (fromQuery) return fromQuery
  }

  throw new EspnImportError('invalid', 'Paste a full ESPN Fantasy URL or a numeric League ID.')
}

export function tryParseEspnLeagueInput(raw: string): EspnLeagueRef | null {
  try {
    return parseEspnLeagueInput(raw)
  } catch {
    return null
  }
}

async function readLeague(url: string, init?: RequestInit): Promise<{ status: number; payload: EspnApiLeague | null }> {
  const response = await fetch(url, init)
  let payload: EspnApiLeague | null = null
  try {
    payload = (await response.json()) as EspnApiLeague
  } catch {
    payload = null
  }
  return { status: response.status, payload }
}

async function fetchSeason(
  leagueId: string,
  season: string,
  espnS2: string,
  swid: string,
  allowProxy: boolean,
): Promise<EspnApiLeague> {
  const cookies = Boolean(espnS2.trim() && swid.trim())
  let proxyMissing = false

  if (cookies && allowProxy) {
    try {
      const proxy = await fetch('/api/espn-league', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leagueId, season, espnS2: espnS2.trim(), swid: swid.trim() }),
      })
      if (proxy.ok) {
        const payload = (await proxy.json()) as EspnApiLeague
        if (payload.teams) return payload
      } else if (proxy.status === 404 || proxy.status === 405) {
        proxyMissing = true
      } else {
        const payload = (await proxy.json().catch(() => null)) as EspnApiLeague | null
        throw espnFailure(payload, proxy.status)
      }
    } catch (error) {
      if (error instanceof EspnImportError) throw error
      if (isNetworkFailure(error) || (error instanceof SyntaxError)) {
        proxyMissing = true
      } else {
        throw error
      }
    }
  } else if (cookies && !allowProxy) {
    proxyMissing = true
  }

  let direct: { status: number; payload: EspnApiLeague | null }
  try {
    direct = await readLeague(leagueUrl(season, leagueId), { credentials: 'omit' })
  } catch (error) {
    if (cookies && proxyMissing) {
      throw new EspnImportError('proxy', 'Private league cookies need the import proxy.')
    }
    throw new EspnImportError('unavailable', isNetworkFailure(error) ? 'Could not reach ESPN from this browser.' : 'ESPN lookup failed.')
  }

  if (direct.status === 200 && direct.payload?.teams) return direct.payload
  if (cookies) {
    throw new EspnImportError(
      proxyMissing ? 'proxy' : 'private',
      proxyMissing
        ? 'Private league cookies need the import proxy.'
        : 'ESPN blocked that private league lookup.',
    )
  }
  if (direct.status === 0) {
    throw new EspnImportError('unavailable', 'Could not reach ESPN from this browser.')
  }
  throw espnFailure(direct.payload, direct.status)
}

function mapEspnPlayer(player: EspnPlayer | undefined): { local: Player | null; label: string } {
  const label = player?.fullName || `${player?.firstName ?? ''} ${player?.lastName ?? ''}`.trim() || 'Unknown player'
  const team = player?.proTeamId != null ? ESPN_PRO_TEAMS[player.proTeamId] ?? null : null
  const pos = player?.defaultPositionId != null ? ESPN_POS[player.defaultPositionId] ?? null : null
  return { local: matchPlayer(label, team, pos), label }
}

function slotsFromEspn(counts: Record<string, number> | undefined): SlotCounts {
  const slots: SlotCounts = { QB: 0, RB: 0, WR: 0, TE: 0, FLEX: 0, SF: 0, K: 0, DST: 0 }
  const add = (type: SlotType, value: number) => {
    slots[type] += value
  }
  add('QB', (counts?.['0'] ?? 0) + (counts?.['1'] ?? 0))
  add('RB', counts?.['2'] ?? 0)
  add('WR', counts?.['4'] ?? 0)
  add('TE', counts?.['6'] ?? 0)
  add('DST', counts?.['16'] ?? 0)
  add('K', counts?.['17'] ?? 0)
  add('FLEX', (counts?.['3'] ?? 0) + (counts?.['5'] ?? 0) + (counts?.['23'] ?? 0))
  add('SF', counts?.['7'] ?? 0)
  const skillSlots = slots.QB + slots.RB + slots.WR + slots.TE + slots.FLEX + slots.SF
  if (SLOT_TYPES.every((type) => slots[type] === 0) || skillSlots === 0) return { ...DEFAULT_SLOTS }
  for (const type of SLOT_TYPES) slots[type] = Math.min(SLOT_LIMITS[type].max, slots[type])
  return clampSlots(slots)
}

function scoringFromEspn(league: EspnApiLeague): ScoringSettings {
  const items = league.settings?.scoringSettings?.scoringItems ?? []
  const rec = items.find((item) => item.statId === 53)?.points
  const teBonus = items.find((item) => item.statId === 57)?.points ?? 0
  return scoringFromReceptions(typeof rec === 'number' ? rec : 0, teBonus > 0)
}

function parseTeam(team: EspnApiTeam): EspnTeam {
  const starters: Player[] = []
  const bench: Player[] = []
  const unmatched: string[] = []
  const used = new Set<string>()
  for (const entry of team.roster?.entries ?? []) {
    const mapped = mapEspnPlayer(entry.playerPoolEntry?.player)
    const benchSlot = entry.lineupSlotId === 20 || entry.lineupSlotId === 21
    if (mapped.local && !used.has(mapped.local.id)) {
      used.add(mapped.local.id)
      if (benchSlot) bench.push(mapped.local)
      else starters.push(mapped.local)
    } else if (!mapped.local) {
      unmatched.push(mapped.label)
    }
  }
  return {
    id: team.id,
    name: team.name || team.abbrev || `Team ${team.id}`,
    starters,
    bench,
    unmatched,
  }
}

function seasonsToTry(preferred?: string): string[] {
  const seasons = [preferred, '2026', '2025'].filter((season): season is string => Boolean(season))
  return [...new Set(seasons)]
}

export async function fetchEspnLeague(
  leagueIdRaw: string,
  espnS2 = '',
  swid = '',
  options: { allowProxy?: boolean } = {},
): Promise<EspnLeagueImport> {
  const ref = parseEspnLeagueInput(leagueIdRaw)
  const allowProxy = options.allowProxy === true
  let lastError: EspnImportError | null = null
  let sawPrivate = false
  let sawUnavailable = false
  let sawProxy = false

  for (const season of seasonsToTry(ref.seasonId)) {
    try {
      const payload = await fetchSeason(ref.leagueId, season, espnS2, swid, allowProxy)
      const teams = (payload.teams ?? []).map(parseTeam)
      if (teams.length === 0) throw new EspnImportError('other', 'ESPN returned that league without teams.')
      return {
        season,
        leagueId: ref.leagueId,
        name: payload.settings?.name || `ESPN league ${ref.leagueId}`,
        slots: slotsFromEspn(payload.settings?.rosterSettings?.lineupSlotCounts),
        scoring: scoringFromEspn(payload),
        teams,
        preferredTeamId: ref.teamId,
      }
    } catch (error) {
      const failure = error instanceof EspnImportError
        ? error
        : new EspnImportError(isNetworkFailure(error) ? 'unavailable' : 'other', error instanceof Error ? error.message : 'ESPN import failed.')
      lastError = failure
      if (failure.kind === 'private') sawPrivate = true
      if (failure.kind === 'unavailable') sawUnavailable = true
      if (failure.kind === 'proxy') sawProxy = true
      if (failure.kind === 'invalid') throw failure
    }
  }

  if (sawProxy) throw new EspnImportError('proxy', lastError?.message || 'Private league cookies need the import proxy.')
  if (sawPrivate) throw new EspnImportError('private', lastError?.message || 'ESPN blocked a public lookup for this league.')
  if (sawUnavailable) throw new EspnImportError('unavailable', lastError?.message || 'Could not reach ESPN from this browser.')
  throw lastError ?? new EspnImportError('other', 'ESPN import failed.')
}
