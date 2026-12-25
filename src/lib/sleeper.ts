import { PLAYERS } from '../data/players'
import { clampSlots, DEFAULT_SLOTS, SLOT_LIMITS, SLOT_TYPES } from './lineup'
import { matchPlayer } from './names'
import { scoringFromReceptions } from './importLineup'
import type { Player, ScoringSettings, SlotCounts, SlotType } from './types'

const SLEEPER = 'https://api.sleeper.app/v1'
const PLAYER_CACHE_KEY = 'ffls-sleeper-players-v1'
const PLAYER_CACHE_MS = 24 * 60 * 60 * 1000

export interface SleeperUser {
  user_id: string
  username: string
  display_name: string
}

export interface SleeperLeague {
  league_id: string
  name: string
  season: string
  roster_positions: string[]
  scoring_settings?: { rec?: number; bonus_rec_te?: number }
}

export interface SleeperRoster {
  owner_id: string | null
  roster_id: number
  starters: string[]
  players: string[]
}

interface SleeperNflPlayer {
  player_id?: string
  full_name?: string | null
  first_name?: string | null
  last_name?: string | null
  team?: string | null
  position?: string | null
  fantasy_positions?: string[] | null
}

interface PlayerCache {
  savedAt: number
}

let memoryPlayers: Record<string, SleeperNflPlayer> | null = null

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (response.status === 404) {
    throw new Error('Sleeper could not find that user.')
  }
  if (!response.ok) {
    throw new Error(`Sleeper request failed (${response.status}).`)
  }
  return (await response.json()) as T
}

export async function fetchSleeperUser(username: string): Promise<SleeperUser> {
  const trimmed = username.trim()
  if (!trimmed) throw new Error('Enter a Sleeper username.')
  const user = await getJson<SleeperUser | null>(`${SLEEPER}/user/${encodeURIComponent(trimmed)}`)
  if (!user?.user_id) throw new Error('No Sleeper user matched that username.')
  return user
}

export async function fetchSleeperLeague(leagueId: string): Promise<SleeperLeague> {
  const league = await getJson<SleeperLeague | null>(`${SLEEPER}/league/${encodeURIComponent(leagueId)}`)
  if (!league?.league_id) throw new Error('Sleeper could not find that league.')
  return league
}

export async function fetchSleeperLeagues(userId: string): Promise<{ season: string; leagues: SleeperLeague[] }> {
  const current = await getJson<SleeperLeague[] | null>(`${SLEEPER}/user/${userId}/leagues/nfl/2026`)
  if (Array.isArray(current) && current.length > 0) {
    return { season: '2026', leagues: current }
  }
  const fallback = await getJson<SleeperLeague[] | null>(`${SLEEPER}/user/${userId}/leagues/nfl/2025`)
  return { season: '2025', leagues: Array.isArray(fallback) ? fallback : [] }
}

export async function fetchSleeperRosters(leagueId: string): Promise<SleeperRoster[]> {
  const rosters = await getJson<SleeperRoster[] | null>(`${SLEEPER}/league/${leagueId}/rosters`)
  return Array.isArray(rosters) ? rosters : []
}

function readPlayerCache(): Record<string, SleeperNflPlayer> | null {
  if (memoryPlayers) return memoryPlayers
  try {
    const raw = localStorage.getItem(PLAYER_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlayerCache
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > PLAYER_CACHE_MS) return null
    return memoryPlayers
  } catch {
    return null
  }
}

export async function loadSleeperPlayers(): Promise<Record<string, SleeperNflPlayer>> {
  const cached = readPlayerCache()
  if (cached) return cached
  const players = await getJson<Record<string, SleeperNflPlayer>>(`${SLEEPER}/players/nfl?active=true`)
  memoryPlayers = players
  try {
    localStorage.setItem(PLAYER_CACHE_KEY, JSON.stringify({ savedAt: Date.now() }))
  } catch {
    // Timestamp cache is optional; the player dump itself stays in memory.
  }
  return players
}

function sleeperPos(player: SleeperNflPlayer | undefined, fallbackId: string): Player['pos'] | null {
  const pos = player?.position || player?.fantasy_positions?.[0] || ''
  if (pos === 'DEF' || pos === 'DST' || TEAMS_IDS.has(fallbackId)) return 'DST'
  if (pos === 'QB' || pos === 'RB' || pos === 'WR' || pos === 'TE' || pos === 'K') return pos
  return null
}

const TEAMS_IDS = new Set(PLAYERS.filter((player) => player.pos === 'DST').map((player) => player.team))

function sleeperName(id: string, player: SleeperNflPlayer | undefined): string {
  if (player?.full_name) return player.full_name
  if (player?.first_name || player?.last_name) return `${player.first_name ?? ''} ${player.last_name ?? ''}`.trim()
  return id
}

export function mapSleeperPlayers(
  ids: string[],
  catalog: Record<string, SleeperNflPlayer>,
): { matched: Player[]; unmatched: string[] } {
  const matched: Player[] = []
  const unmatched: string[] = []
  const used = new Set<string>()
  for (const id of ids) {
    if (!id || id === '0') continue
    const remote = catalog[id]
    const name = sleeperName(id, remote)
    const pos = sleeperPos(remote, id)
    const team = remote?.team || (TEAMS_IDS.has(id) ? id : null)
    const local = matchPlayer(name, team, pos)
    if (local && !used.has(local.id)) {
      matched.push(local)
      used.add(local.id)
    } else {
      unmatched.push(name)
    }
  }
  return { matched, unmatched }
}

export function slotsFromSleeper(positions: string[] | undefined): SlotCounts {
  const slots: SlotCounts = { QB: 0, RB: 0, WR: 0, TE: 0, FLEX: 0, SF: 0, K: 0, DST: 0 }
  for (const raw of positions ?? []) {
    const pos = raw.toUpperCase()
    if (pos === 'BN' || pos === 'IR' || pos === 'TAXI') continue
    const mapped: SlotType | null =
      pos === 'QB' ? 'QB'
        : pos === 'RB' ? 'RB'
          : pos === 'WR' ? 'WR'
            : pos === 'TE' ? 'TE'
              : pos === 'K' ? 'K'
                : pos === 'DEF' || pos === 'DST' ? 'DST'
                  : pos === 'FLEX' || pos === 'WRRB_FLEX' || pos === 'REC_FLEX' ? 'FLEX'
                    : pos === 'SUPER_FLEX' || pos === 'SUPERFLEX' ? 'SF'
                      : null
    if (mapped) slots[mapped] += 1
  }
  if (SLOT_TYPES.every((type) => slots[type] === 0)) return { ...DEFAULT_SLOTS }
  for (const type of SLOT_TYPES) {
    slots[type] = Math.min(SLOT_LIMITS[type].max, slots[type])
  }
  return clampSlots(slots)
}

export function scoringFromSleeper(league: SleeperLeague): ScoringSettings {
  const rec = league.scoring_settings?.rec
  const tePremium = (league.scoring_settings?.bonus_rec_te ?? 0) > 0
  return scoringFromReceptions(typeof rec === 'number' ? rec : 1, tePremium)
}
