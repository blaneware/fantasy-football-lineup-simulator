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

function espnError(payload: EspnApiLeague | null, status: number): string {
  const detail = payload?.details?.[0]?.type
  if (status === 401 || detail === 'AUTH_LEAGUE_NOT_VISIBLE') {
    return 'This ESPN league is private. Add espn_s2 and SWID, or paste the roster instead.'
  }
  if (status === 404) return 'ESPN could not find that league ID for 2026 or 2025.'
  return payload?.messages?.[0] || `ESPN request failed (${status}).`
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

async function fetchSeason(leagueId: string, season: string, espnS2: string, swid: string): Promise<EspnApiLeague> {
  const cookies = espnS2.trim() && swid.trim()
  if (cookies) {
    try {
      const proxy = await fetch('/api/espn-league', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leagueId, season, espnS2: espnS2.trim(), swid: swid.trim() }),
      })
      if (proxy.ok) return (await proxy.json()) as EspnApiLeague
      if (proxy.status !== 404) {
        const payload = (await proxy.json().catch(() => null)) as EspnApiLeague | null
        throw new Error(espnError(payload, proxy.status))
      }
    } catch (error) {
      if (error instanceof Error && !/Failed to fetch|proxy/i.test(error.message) && error.message !== 'Failed to fetch') {
        if (!/404|Failed to fetch|NetworkError|proxy unavailable/i.test(error.message)) throw error
      }
    }
  }

  const direct = await readLeague(leagueUrl(season, leagueId), { credentials: 'omit' })
  if (direct.status === 200 && direct.payload?.teams) return direct.payload
  if (cookies) {
    throw new Error(
      'Private ESPN leagues need a server proxy because browsers cannot attach espn_s2/SWID cookies. Use Paste ESPN Roster, or run the local preview which includes the proxy.',
    )
  }
  throw new Error(espnError(direct.payload, direct.status))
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

export async function fetchEspnLeague(leagueIdRaw: string, espnS2 = '', swid = ''): Promise<EspnLeagueImport> {
  const leagueId = leagueIdRaw.trim()
  if (!/^\d{1,12}$/.test(leagueId)) throw new Error('Enter a numeric ESPN league ID.')

  let lastError: Error | null = null
  for (const season of ['2026', '2025']) {
    try {
      const payload = await fetchSeason(leagueId, season, espnS2, swid)
      const teams = (payload.teams ?? []).map(parseTeam)
      if (teams.length === 0) throw new Error('ESPN returned that league without teams.')
      return {
        season,
        leagueId,
        name: payload.settings?.name || `ESPN league ${leagueId}`,
        slots: slotsFromEspn(payload.settings?.rosterSettings?.lineupSlotCounts),
        scoring: scoringFromEspn(payload),
        teams,
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('ESPN import failed.')
    }
  }
  throw lastError ?? new Error('ESPN import failed.')
}
