export const LEAGUE_SYNC_STORAGE_KEY = 'ffls-league-sync-v1'

export interface SleeperLeagueSync {
  platform: 'sleeper'
  username: string
  userId: string
  leagueId: string
  leagueName: string
  season: string
  syncedAt: number
  lastError: string | null
}

export interface EspnLeagueSync {
  platform: 'espn'
  leagueId: string
  leagueName: string
  season: string
  teamId: number
  teamName: string
  syncedAt: number
  lastError: string | null
}

export type SavedLeagueSync = SleeperLeagueSync | EspnLeagueSync

export interface LeagueSyncState {
  last: SavedLeagueSync | null
  sleeper: SleeperLeagueSync | null
  espn: EspnLeagueSync | null
}

const EMPTY_SYNC: LeagueSyncState = { last: null, sleeper: null, espn: null }

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function parseSleeper(value: unknown): SleeperLeagueSync | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<SleeperLeagueSync>
  const username = asString(row.username)
  const userId = asString(row.userId)
  const leagueId = asString(row.leagueId)
  const leagueName = asString(row.leagueName)
  const season = asString(row.season)
  const syncedAt = asNumber(row.syncedAt)
  if (!username || !userId || !leagueId || !leagueName || !season || syncedAt == null) return null
  return {
    platform: 'sleeper',
    username,
    userId,
    leagueId,
    leagueName,
    season,
    syncedAt,
    lastError: asString(row.lastError) || null,
  }
}

function parseEspn(value: unknown): EspnLeagueSync | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<EspnLeagueSync>
  const leagueId = asString(row.leagueId)
  const leagueName = asString(row.leagueName)
  const season = asString(row.season)
  const teamName = asString(row.teamName)
  const teamId = asNumber(row.teamId)
  const syncedAt = asNumber(row.syncedAt)
  if (!leagueId || !/^\d{1,12}$/.test(leagueId) || !leagueName || !season || !teamName || teamId == null || syncedAt == null) {
    return null
  }
  return {
    platform: 'espn',
    leagueId,
    leagueName,
    season,
    teamId,
    teamName,
    syncedAt,
    lastError: asString(row.lastError) || null,
  }
}

function parseLast(value: unknown, sleeper: SleeperLeagueSync | null, espn: EspnLeagueSync | null): SavedLeagueSync | null {
  if (!value || typeof value !== 'object') {
    if (sleeper && espn) return sleeper.syncedAt >= espn.syncedAt ? sleeper : espn
    return sleeper ?? espn
  }
  const platform = (value as { platform?: unknown }).platform
  if (platform === 'sleeper') return parseSleeper(value) ?? sleeper
  if (platform === 'espn') return parseEspn(value) ?? espn
  return sleeper ?? espn
}

export function loadLeagueSync(): LeagueSyncState {
  try {
    const raw = localStorage.getItem(LEAGUE_SYNC_STORAGE_KEY)
    if (!raw) return EMPTY_SYNC
    const parsed = JSON.parse(raw) as Partial<LeagueSyncState>
    const sleeper = parseSleeper(parsed.sleeper)
    const espn = parseEspn(parsed.espn)
    return {
      last: parseLast(parsed.last, sleeper, espn),
      sleeper,
      espn,
    }
  } catch {
    return EMPTY_SYNC
  }
}

function writeLeagueSync(state: LeagueSyncState): LeagueSyncState {
  localStorage.setItem(LEAGUE_SYNC_STORAGE_KEY, JSON.stringify(state))
  return state
}

export function saveSleeperLeagueSync(
  input: Omit<SleeperLeagueSync, 'platform' | 'syncedAt' | 'lastError'> & { syncedAt?: number },
): LeagueSyncState {
  const current = loadLeagueSync()
  const sleeper: SleeperLeagueSync = {
    platform: 'sleeper',
    username: input.username.trim(),
    userId: input.userId.trim(),
    leagueId: input.leagueId.trim(),
    leagueName: input.leagueName.trim(),
    season: input.season.trim(),
    syncedAt: input.syncedAt ?? Date.now(),
    lastError: null,
  }
  return writeLeagueSync({ last: sleeper, sleeper, espn: current.espn })
}

export function saveEspnLeagueSync(
  input: Omit<EspnLeagueSync, 'platform' | 'syncedAt' | 'lastError'> & { syncedAt?: number },
): LeagueSyncState {
  const current = loadLeagueSync()
  const espn: EspnLeagueSync = {
    platform: 'espn',
    leagueId: input.leagueId.trim(),
    leagueName: input.leagueName.trim(),
    season: input.season.trim(),
    teamId: input.teamId,
    teamName: input.teamName.trim(),
    syncedAt: input.syncedAt ?? Date.now(),
    lastError: null,
  }
  return writeLeagueSync({ last: espn, sleeper: current.sleeper, espn })
}

export function markLeagueSyncError(message: string): LeagueSyncState {
  const current = loadLeagueSync()
  if (!current.last) return current
  const lastError = message.trim() || 'Sync failed.'
  if (current.last.platform === 'sleeper' && current.sleeper) {
    const sleeper = { ...current.sleeper, lastError }
    return writeLeagueSync({ last: sleeper, sleeper, espn: current.espn })
  }
  if (current.last.platform === 'espn' && current.espn) {
    const espn = { ...current.espn, lastError }
    return writeLeagueSync({ last: espn, sleeper: current.sleeper, espn })
  }
  return current
}

export function leagueSyncLabel(sync: SavedLeagueSync): string {
  if (sync.platform === 'sleeper') return `Sleeper · ${sync.leagueName}`
  return `ESPN · ${sync.leagueName} · ${sync.teamName}`
}

export function formatSyncedAt(syncedAt: number, now = Date.now()): string {
  const delta = Math.max(0, now - syncedAt)
  if (delta < 45_000) return 'just now'
  const minutes = Math.round(delta / 60_000)
  if (minutes < 90) return `${Math.max(1, minutes)} min ago`
  const hours = Math.round(delta / 3_600_000)
  if (hours < 36) return `${Math.max(1, hours)} hr ago`
  const days = Math.round(delta / 86_400_000)
  return `${Math.max(1, days)} day${days === 1 ? '' : 's'} ago`
}
