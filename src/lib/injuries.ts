import { INJURY_SNAPSHOT } from '../data/injuries'
import { PLAYER_PHOTOS } from '../data/playerPhotos'
import { PLAYERS } from '../data/players'
import { normalizeName } from './names'
import { isPlayerReleased, loadSleeperCatalog } from './playerCatalog'
import type { InjuryRecord, InjuryStatus, Player } from './types'

const ESPN_INJURIES = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries'
const ESPN_INJURIES_FALLBACK = 'https://site.web.api.espn.com/apis/site/v2/sports/football/nfl/injuries'
const CACHE_KEY = 'ffls-injuries-v10'
const CACHE_MS = 30 * 60 * 1000

const HEALTHY: InjuryRecord = {
  status: 'ACT',
  source: 'snapshot',
  updatedAt: '2026-12-28T17:00:00Z',
}

const NAME_ALIASES: Record<string, string> = {
  'chigoziem okonkwo': 'chig okonkwo',
}

export const INJURY_LABELS: Record<InjuryStatus, string> = {
  ACT: 'Active',
  Q: 'Questionable',
  D: 'Doubtful',
  O: 'Out',
  IR: 'IR',
  PUP: 'PUP',
  SUS: 'Suspended',
  EXEMPT: 'Exempt',
}

export const INJURY_SHORT: Record<InjuryStatus, string> = {
  ACT: 'ACT',
  Q: 'Q',
  D: 'D',
  O: 'OUT',
  IR: 'IR',
  PUP: 'PUP',
  SUS: 'SUS',
  EXEMPT: 'EXEMPT',
}

interface InjuryCache {
  savedAt: number
  records: Record<string, InjuryRecord>
}

interface EspnInjuryRow {
  name: string
  team: string
  pos: string
  status: string | null
  bodyPart?: string
  note?: string
  updatedAt: string
}

interface SleeperInjuryRow {
  sleeperId: string
  name: string
  team: string | null
  pos: string | null
  fantasy: string[]
  injuryStatus: string | null
  rosterStatus: string | null
  bodyPart?: string
  note?: string
}

let memoryRecords: Record<string, InjuryRecord> | null = null
let injuriesRevision = 0

export function injuryRevision(): number {
  return injuriesRevision
}

function bumpInjuryRevision() {
  injuriesRevision += 1
}

function aliasKeys(name: string): string[] {
  const key = normalizeName(name)
  const alias = NAME_ALIASES[key]
  return alias ? [key, alias] : [key]
}

function mapStatus(raw: string | null | undefined): InjuryStatus | null {
  if (!raw) return null
  const value = raw.trim().toLowerCase().replace(/['’]/g, '')
  if (value === 'questionable' || value === 'q') return 'Q'
  if (value === 'doubtful' || value === 'd') return 'D'
  if (value === 'out' || value === 'o' || value === 'cov' || value === 'inactive') return 'O'
  if (value === 'ir' || value === 'injured reserve') return 'IR'
  if (value === 'pup' || value === 'physically unable to perform') return 'PUP'
  if (value === 'sus' || value === 'suspension' || value === 'suspended') return 'SUS'
  if (value === 'nfi' || value === 'non football injury' || value === 'non-football injury') return 'IR'
  if (
    value === 'na' ||
    value === 'exempt' ||
    value === 'commissioners exempt' ||
    value === 'commissioner exempt' ||
    value === 'exempt list' ||
    value === 'commissioners exempt list'
  ) {
    return 'EXEMPT'
  }
  if (value === 'active' || value === 'act') return 'ACT'
  return null
}

export function isSeasonEnding(status: InjuryStatus | null | undefined): boolean {
  return status === 'IR' || status === 'PUP' || status === 'SUS' || status === 'EXEMPT'
}

export function isGameDayInactive(
  status: InjuryStatus | null | undefined,
  bodyPart?: string | null,
  note?: string | null,
): boolean {
  if (status !== 'O' && status !== 'Q' && status !== 'D') return false
  const body = String(bodyPart ?? '').toLowerCase()
  const text = String(note ?? '').toLowerCase()
  if (body.includes("coach's decision") || body.includes('coach decision')) return true
  return /\bcoach'?s decision\b/.test(text) && /\binactive\b/.test(text)
}

function clipNote(value: string | null | undefined): string | undefined {
  const text = (value ?? '')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return undefined
  if (['questionable', 'doubtful', 'out', 'injured reserve', 'active'].includes(text.toLowerCase())) {
    return undefined
  }
  return text.length > 220 ? `${text.slice(0, 217).trim()}...` : text
}

export function alignedInjuryNote(status: InjuryStatus, note?: string | null): string | undefined {
  const text = clipNote(note)
  if (!text) return undefined
  const lower = text.toLowerCase()
  if ((status === 'IR' || status === 'PUP' || status === 'SUS' || status === 'EXEMPT' || status === 'O') && /\bquestionable\b/.test(lower) && !/\b(injured reserve|\bir\b|ruled out|out for)\b/.test(lower)) {
    return undefined
  }
  return text
}

export function snapshotInjury(playerId: string): InjuryRecord {
  return INJURY_SNAPSHOT[playerId] ?? HEALTHY
}

export function injuryTitle(record: InjuryRecord): string {
  const parts = [INJURY_LABELS[record.status]]
  if (record.bodyPart) parts.push(record.bodyPart)
  if (record.note) parts.push(record.note)
  return parts.join(' · ')
}

export function isUnavailable(status: InjuryStatus): boolean {
  return status === 'O' || status === 'IR' || status === 'PUP' || status === 'SUS' || status === 'EXEMPT'
}

export function currentInjuryStatus(playerId: string): InjuryStatus {
  if (memoryRecords) return memoryRecords[playerId]?.status ?? 'ACT'
  return snapshotInjury(playerId).status
}

export function isPlayerUnavailable(playerId: string): boolean {
  if (isPlayerReleased(playerId)) return true
  if (PLAYERS.some((player) => player.id === playerId && player.team === 'FA')) return true
  return isUnavailable(currentInjuryStatus(playerId))
}

function readCache(): Record<string, InjuryRecord> | null {
  if (memoryRecords) return memoryRecords
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as InjuryCache
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > CACHE_MS || !parsed.records) return null
    memoryRecords = parsed.records
    bumpInjuryRevision()
    return parsed.records
  } catch {
    return null
  }
}

function writeCache(records: Record<string, InjuryRecord>) {
  memoryRecords = records
  bumpInjuryRevision()
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), records } satisfies InjuryCache))
  } catch {
    // Cache is optional; the in-memory map still updates the UI.
  }
}

function normalizeTeam(raw: string | null | undefined): string | null {
  const value = String(raw ?? '').toUpperCase()
  if (!value) return null
  if (value === 'WSH' || value === 'WAS') return 'WAS'
  if (value === 'JAC' || value === 'JAX') return 'JAX'
  if (value === 'LA' || value === 'LAR') return 'LAR'
  return value
}

function normalizePos(raw: string | null | undefined): string | null {
  const value = String(raw ?? '').toUpperCase()
  if (!value) return null
  if (value === 'PK') return 'K'
  if (value === 'DEF') return 'DST'
  return value
}

function positionsMatch(player: Player, pos?: string | null, fantasy: string[] = []): boolean {
  const mapped = normalizePos(pos)
  if (mapped && (player.pos === mapped || (mapped === 'DST' && player.pos === 'DST'))) return true
  return fantasy.some((entry) => normalizePos(entry) === player.pos)
}

function indexPlayers() {
  const byName = new Map<string, Player[]>()
  const bySleeper = new Map<string, Player>()
  for (const player of PLAYERS) {
    if (player.pos === 'DST') continue
    const sleeperId = PLAYER_PHOTOS[player.id]?.sleeperId
    if (sleeperId) bySleeper.set(sleeperId, player)
    for (const key of aliasKeys(player.name)) {
      const list = byName.get(key) ?? []
      list.push(player)
      byName.set(key, list)
    }
  }
  return { byName, bySleeper }
}

function matchLocal(
  byName: Map<string, Player[]>,
  name: string,
  team?: string | null,
  pos?: string | null,
  fantasy: string[] = [],
): Player | null {
  const hits: Player[] = []
  for (const key of aliasKeys(name)) {
    hits.push(...(byName.get(key) ?? []))
  }
  if (hits.length === 0) return null
  const unique = [...new Map(hits.map((player) => [player.id, player])).values()]
  const teamKey = normalizeTeam(team)
  if (!teamKey || (!normalizePos(pos) && fantasy.length === 0)) return null
  const matched = unique.filter((player) => player.team === teamKey && positionsMatch(player, pos, fantasy))
  return matched.length === 1 ? matched[0] : matched[0] ?? null
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Injury request failed (${response.status})`)
  return (await response.json()) as T
}

export function parseEspnInjuries(payload: unknown): EspnInjuryRow[] {
  const root = payload as {
    timestamp?: string
    injuries?: {
      injuries?: {
        status?: string
        date?: string
        shortComment?: string
        longComment?: string
        details?: { type?: string; detail?: string }
        athlete?: {
          displayName?: string
          position?: { abbreviation?: string }
          team?: { abbreviation?: string }
        }
      }[]
    }[]
  }
  const rows: EspnInjuryRow[] = []
  for (const team of root.injuries ?? []) {
    for (const item of team.injuries ?? []) {
      const athlete = item.athlete
      if (!athlete?.displayName) continue
      let abbr = athlete.team?.abbreviation ?? ''
      if (abbr === 'WSH') abbr = 'WAS'
      let pos = athlete.position?.abbreviation ?? ''
      if (pos === 'PK') pos = 'K'
      const short = alignedInjuryNote(mapStatus(item.status) ?? 'ACT', item.shortComment)
      const long = alignedInjuryNote(mapStatus(item.status) ?? 'ACT', item.longComment)
      rows.push({
        name: athlete.displayName,
        team: abbr,
        pos,
        status: item.status ?? null,
        bodyPart: item.details?.type || item.details?.detail,
        note: short ?? long,
        updatedAt: item.date || root.timestamp || new Date().toISOString(),
      })
    }
  }
  return rows
}

export function parseSleeperInjuries(payload: unknown): SleeperInjuryRow[] {
  const catalog = payload as Record<string, {
    player_id?: string | null
    full_name?: string | null
    first_name?: string | null
    last_name?: string | null
    team?: string | null
    position?: string | null
    fantasy_positions?: string[] | null
    injury_status?: string | null
    status?: string | null
    injury_body_part?: string | null
    injury_notes?: string | null
  }>
  const rows: SleeperInjuryRow[] = []
  for (const [id, player] of Object.entries(catalog)) {
    const name = player.full_name || `${player.first_name ?? ''} ${player.last_name ?? ''}`.trim()
    if (!name) continue
    const status = mapStatus(player.injury_status) ?? mapStatus(player.status) ?? 'ACT'
    rows.push({
      sleeperId: String(player.player_id || id),
      name,
      team: player.team ?? null,
      pos: player.position ?? null,
      fantasy: player.fantasy_positions ?? [],
      injuryStatus: player.injury_status ?? null,
      rosterStatus: player.status ?? null,
      bodyPart: player.injury_body_part ?? undefined,
      note: alignedInjuryNote(status, player.injury_notes),
    })
  }
  return rows
}

export function mergeLiveInjuries(
  espnRows: EspnInjuryRow[] | null,
  sleeperRows: SleeperInjuryRow[] | null,
): Record<string, InjuryRecord> {
  const { byName, bySleeper } = indexPlayers()
  const espnById = new Map<string, EspnInjuryRow>()
  const sleeperById = new Map<string, SleeperInjuryRow>()

  for (const row of espnRows ?? []) {
    const local = matchLocal(byName, row.name, row.team, row.pos)
    if (!local) continue
    const current = espnById.get(local.id)
    const nextStatus = mapStatus(row.status)
    const currentStatus = current ? mapStatus(current.status) : null
    if (!current || (nextStatus && nextStatus !== 'ACT' && currentStatus === 'ACT')) {
      espnById.set(local.id, row)
    }
  }

  for (const row of sleeperRows ?? []) {
    const pos = row.pos === 'DEF' ? 'DST' : row.pos
    const local = bySleeper.get(row.sleeperId) ?? matchLocal(byName, row.name, row.team, pos, row.fantasy)
    if (!local) continue
    if (!sleeperById.has(local.id)) sleeperById.set(local.id, row)
  }

  const records: Record<string, InjuryRecord> = { ...INJURY_SNAPSHOT }
  for (const player of PLAYERS) {
    if (player.pos === 'DST') continue
    const espn = espnById.get(player.id)
    const sleeper = sleeperById.get(player.id)
    const espnStatus = mapStatus(espn?.status)
    const sleeperInj = mapStatus(sleeper?.injuryStatus)
    const sleeperRoster = mapStatus(sleeper?.rosterStatus)
    const sleeperReserve = isSeasonEnding(sleeperInj)
      ? sleeperInj
      : isSeasonEnding(sleeperRoster)
        ? sleeperRoster
        : null
    const sleeperGameDay = isGameDayInactive(sleeperInj ?? sleeperRoster, sleeper?.bodyPart, sleeper?.note)
    const sleeperLive =
      sleeperReserve ??
      (sleeperInj && sleeperInj !== 'ACT' ? sleeperInj : null) ??
      (sleeperRoster && sleeperRoster !== 'ACT' ? sleeperRoster : null)
    const espnGameDay = isGameDayInactive(espnStatus, espn?.bodyPart, espn?.note)
    const snapshot = INJURY_SNAPSHOT[player.id]
    const snapshotReserve = isSeasonEnding(snapshot?.status) ? snapshot : null
    const liveReserve = isSeasonEnding(espnStatus) || Boolean(sleeperReserve)

    let next: InjuryRecord | null = snapshot ?? null

    const sleeperRecord = (status: InjuryStatus): InjuryRecord => ({
      status,
      source: 'sleeper',
      updatedAt: new Date().toISOString(),
      ...(sleeper?.bodyPart || espn?.bodyPart ? { bodyPart: sleeper?.bodyPart || espn?.bodyPart } : {}),
      ...(alignedInjuryNote(status, sleeper?.note || espn?.note) ? { note: alignedInjuryNote(status, sleeper?.note || espn?.note) } : {}),
    })

    if (!espnRows && sleeperRows) {
      // ESPN is down: Sleeper's current tags are the source of truth.
      if (sleeperReserve) {
        next = sleeperRecord(sleeperReserve)
      } else if (snapshotReserve && sleeperLive && sleeperLive !== 'ACT') {
        // Keep a season-ending snapshot tag when Sleeper still shows a stale Q/D/O report.
        next = snapshotReserve
      } else if (sleeperLive && sleeperLive !== 'ACT' && !sleeperGameDay) {
        next = sleeperRecord(sleeperLive)
      } else if (sleeper) {
        next = snapshotReserve
      } else {
        next = snapshot ?? null
      }
    } else if (espnStatus === 'ACT' || espnGameDay) {
      next = sleeperReserve && espnStatus !== 'ACT' ? sleeperRecord(sleeperReserve) : null
    } else if (sleeperReserve) {
      next = sleeperRecord(sleeperReserve)
    } else if (snapshotReserve && !liveReserve) {
      // Keep a season-ending snapshot tag when ESPN/Sleeper still show a stale Q/D/O report.
      next = snapshotReserve
    } else if (
      (espnStatus === 'Q' || espnStatus === 'D' || espnStatus === 'O' || espnStatus === 'IR' || espnStatus === 'PUP' || espnStatus === 'SUS' || espnStatus === 'EXEMPT') &&
      !espnGameDay
    ) {
      next = {
        status: espnStatus,
        source: 'espn',
        updatedAt: espn?.updatedAt || HEALTHY.updatedAt,
        ...(espn?.bodyPart || sleeper?.bodyPart ? { bodyPart: espn?.bodyPart || sleeper?.bodyPart } : {}),
        ...(alignedInjuryNote(espnStatus, espn?.note || sleeper?.note) ? { note: alignedInjuryNote(espnStatus, espn?.note || sleeper?.note) } : {}),
      }
    } else if (!espnRows && snapshot) {
      next = snapshot
    } else if (sleeper && !sleeperInj) {
      next = snapshotReserve
    }

    if (next && next.status !== 'ACT') records[player.id] = next
    else delete records[player.id]
  }
  return records
}

export async function refreshInjuries(options: { force?: boolean } = {}): Promise<Record<string, InjuryRecord>> {
  if (!options.force) {
    const cached = readCache()
    if (cached) return cached
  } else {
    memoryRecords = null
  }

  let espnRows: EspnInjuryRow[] | null = null
  let sleeperRows: SleeperInjuryRow[] | null = null

  try {
    espnRows = parseEspnInjuries(await fetchJson(ESPN_INJURIES))
  } catch {
    try {
      espnRows = parseEspnInjuries(await fetchJson(ESPN_INJURIES_FALLBACK))
    } catch {
      espnRows = null
    }
  }

  try {
    sleeperRows = parseSleeperInjuries(await loadSleeperCatalog())
  } catch {
    sleeperRows = null
  }

  if (!espnRows && !sleeperRows) {
    memoryRecords = { ...INJURY_SNAPSHOT }
    bumpInjuryRevision()
    return memoryRecords
  }

  const records = mergeLiveInjuries(espnRows, sleeperRows)
  writeCache(records)
  return records
}

export function injuryFor(
  playerId: string,
  live: Record<string, InjuryRecord> | null,
): InjuryRecord {
  if (live) return live[playerId] ?? HEALTHY
  return snapshotInjury(playerId)
}
