import { fetchEspnLeague } from './espn'
import { fillImportedLineup, type ImportResult } from './importLineup'
import {
  loadLeagueSync,
  markLeagueSyncError,
  saveEspnLeagueSync,
  saveSleeperLeagueSync,
  type EspnLeagueSync,
  type SavedLeagueSync,
  type SleeperLeagueSync,
} from './leagueSync'
import {
  fetchSleeperLeague,
  fetchSleeperRosters,
  fetchSleeperUser,
  loadSleeperPlayers,
  mapSleeperPlayers,
  scoringFromSleeper,
  slotsFromSleeper,
} from './sleeper'

export async function importSleeperLeague(input: {
  username: string
  userId: string
  leagueId: string
  leagueName?: string
  season?: string
}): Promise<ImportResult> {
  const league = await fetchSleeperLeague(input.leagueId)
  const [rosters, catalog] = await Promise.all([
    fetchSleeperRosters(league.league_id),
    loadSleeperPlayers(),
  ])
  const mine = rosters.find((roster) => roster.owner_id === input.userId)
  if (!mine) throw new Error('Could not find your roster in that Sleeper league.')
  const starters = mapSleeperPlayers(mine.starters ?? [], catalog)
  const all = mapSleeperPlayers(mine.players ?? [], catalog)
  const nextSlots = slotsFromSleeper(league.roster_positions)
  const season = league.season || input.season || ''
  saveSleeperLeagueSync({
    username: input.username,
    userId: input.userId,
    leagueId: league.league_id,
    leagueName: league.name || input.leagueName || 'Sleeper league',
    season,
  })
  return {
    source: `Sleeper · ${league.name || input.leagueName || 'Sleeper league'}${season ? ` · ${season}` : ''}`,
    slots: nextSlots,
    scoring: scoringFromSleeper(league),
    lineup: fillImportedLineup(nextSlots, starters.matched, all.matched),
    unmatched: [...new Set([...starters.unmatched, ...all.unmatched])],
  }
}

export async function importEspnTeam(input: {
  leagueId: string
  teamId: number
  espnS2?: string
  swid?: string
  allowProxy?: boolean
}): Promise<ImportResult> {
  const league = await fetchEspnLeague(input.leagueId, input.espnS2 ?? '', input.swid ?? '', {
    allowProxy: input.allowProxy === true,
  })
  const team = league.teams.find((row) => row.id === input.teamId)
  if (!team) {
    throw new Error('Could not find that ESPN team anymore. Load the league and pick your team again.')
  }
  saveEspnLeagueSync({
    leagueId: league.leagueId,
    leagueName: league.name,
    season: league.season,
    teamId: team.id,
    teamName: team.name,
  })
  return {
    source: `ESPN · ${league.name} · ${team.name} · ${league.season}`,
    slots: league.slots,
    scoring: league.scoring,
    lineup: fillImportedLineup(league.slots, team.starters, team.bench),
    unmatched: team.unmatched,
  }
}

async function resyncSleeper(saved: SleeperLeagueSync): Promise<ImportResult> {
  const userId = saved.userId || (await fetchSleeperUser(saved.username)).user_id
  return importSleeperLeague({
    username: saved.username,
    userId,
    leagueId: saved.leagueId,
    leagueName: saved.leagueName,
    season: saved.season,
  })
}

async function resyncEspn(saved: EspnLeagueSync): Promise<ImportResult> {
  return importEspnTeam({
    leagueId: saved.leagueId,
    teamId: saved.teamId,
  })
}

export async function resyncSavedLeague(saved: SavedLeagueSync | null = loadLeagueSync().last): Promise<ImportResult> {
  if (!saved) throw new Error('No saved league to sync yet.')
  try {
    return saved.platform === 'sleeper' ? await resyncSleeper(saved) : await resyncEspn(saved)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not sync that league again.'
    markLeagueSyncError(message)
    throw error instanceof Error ? error : new Error(message)
  }
}
