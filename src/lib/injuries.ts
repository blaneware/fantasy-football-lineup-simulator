import { INJURY_SNAPSHOT } from '../data/injuries'
import { PLAYERS } from '../data/players'
import { normalizeName } from './names'
import type { InjuryRecord, InjuryStatus, Player } from './types'

const ESPN_INJURIES = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries'
const SLEEPER_PLAYERS = 'https://api.sleeper.app/v1/players/nfl'
const CACHE_KEY = 'ffls-injuries-v3'
const CACHE_MS = 30 * 60 * 1000

const HEALTHY: InjuryRecord = {
  status: 'ACT',
  source: 'snapshot',
  updatedAt: '2026-12-23T04:17:37Z',
}

const NAME_ALIASES: Record<string, string> = {
  'hollywood brown': 'marquise brown',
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
}

export const INJURY_SHORT: Record<InjuryStatus, string> = {
  ACT: 'ACT',
  Q: 'Q',
  D: 'D',
  O: 'OUT',
  IR: 'IR',
  PUP: 'PUP',
  SUS: 'SUS',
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

function aliasKeys(name: string): string[] {
  const key = normalizeName(name)
  const alias = NAME_ALIASES[key]
  return alias ? [key, alias] : [key]
}

function mapStatus(raw: string | null | undefined): InjuryStatus | null {
  if (!raw) return null
  const value = raw.trim().toLowerCase()
  if (value === 'questionable' || value === 'q') return 'Q'
  if (value === 'doubtful' || value === 'd') return 'D'
  if (value === 'out' || value === 'o' || value === 'cov') return 'O'
  if (value === 'ir' || value === 'injured reserve') return 'IR'
  if (value === 'pup' || value === 'physically unable to perform') return 'PUP'
  if (value === 'sus' || value === 'suspension' || value === 'suspended') return 'SUS'
  if (value === 'active' || value === 'act') return 'ACT'
  return null
}

function clipNote(value: string | null | undefined): string | undefined {
  const text = (value ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return undefined
  if (['questionable', 'doubtful', 'out', 'injured reserve', 'active'].includes(text.toLowerCase())) {
    return undefined
  }
  return text.length > 220 ? `${text.slice(0, 217).trim()}...` : text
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
  return status === 'O' || status === 'IR' || status === 'PUP' || status === 'SUS'
}

function readCache(): Record<string, InjuryRecord> | null {
  if (memoryRecords) return memoryRecords
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as InjuryCache
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > CACHE_MS || !parsed.records) return null
    memoryRecords = parsed.records
    return parsed.records
  } catch {
    return null
  }
}

function writeCache(records: Record<string, InjuryRecord>) {
  memoryRecords = records
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), records } satisfies InjuryCache))
  } catch {
    // Cache is optional; the in-memory map still updates the UI.
  }
}

function indexPlayers() {
  const byName = new Map<string, Player[]>()
  for (const player of PLAYERS) {
    if (player.pos === 'DST') continue
    for (const key of aliasKeys(player.name)) {
      const list = byName.get(key) ?? []
      list.push(player)
      byName.set(key, list)
    }
  }
  return byName
}

function matchLocal(byName: Map<string, Player[]>, name: string, team?: string | null, pos?: string | null): Player | null {
  const hits: Player[] = []
  for (const key of aliasKeys(name)) {
    hits.push(...(byName.get(key) ?? []))
  }
  if (hits.length === 0) return null
  const unique = [...new Map(hits.map((player) => [player.id, player])).values()]
  const posHit = pos ? unique.filter((player) => player.pos === pos || (pos === 'DEF' && player.pos === 'DST')) : unique
  const pool = posHit.length > 0 ? posHit : unique
  const teamHit = team ? pool.find((player) => player.team === team) : null
  return teamHit ?? pool[0] ?? null
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Injury request failed (${response.status})`)
  return (await response.json()) as T
}

function parseEspn(payload: unknown): EspnInjuryRow[] {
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
      const short = clipNote(item.shortComment)
      const long = clipNote(item.longComment)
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

function parseSleeper(payload: unknown): SleeperInjuryRow[] {
  const catalog = payload as Record<string, {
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
  for (const player of Object.values(catalog)) {
    const name = player.full_name || `${player.first_name ?? ''} ${player.last_name ?? ''}`.trim()
    if (!name) continue
    rows.push({
      name,
      team: player.team ?? null,
      pos: player.position ?? null,
      fantasy: player.fantasy_positions ?? [],
      injuryStatus: player.injury_status ?? null,
      rosterStatus: player.status ?? null,
      bodyPart: player.injury_body_part ?? undefined,
      note: clipNote(player.injury_notes),
    })
  }
  return rows
}

function mergeLive(
  espnRows: EspnInjuryRow[] | null,
  sleeperRows: SleeperInjuryRow[] | null,
): Record<string, InjuryRecord> {
  const byName = indexPlayers()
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
    const local = matchLocal(byName, row.name, row.team, pos)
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
    const sleeperReserve =
      sleeperInj === 'IR' || sleeperInj === 'PUP' || sleeperInj === 'SUS'
        ? sleeperInj
        : sleeperRoster === 'IR' || sleeperRoster === 'PUP' || sleeperRoster === 'SUS'
          ? sleeperRoster
          : null
    const snapshot = INJURY_SNAPSHOT[player.id]
    const snapshotReserve =
      snapshot?.status === 'IR' || snapshot?.status === 'PUP' || snapshot?.status === 'SUS'
        ? snapshot
        : null

    let next: InjuryRecord | null = snapshot ?? null

    if (espnStatus === 'Q' || espnStatus === 'D' || espnStatus === 'O' || espnStatus === 'IR') {
      next = {
        status: espnStatus,
        source: 'espn',
        updatedAt: espn?.updatedAt || HEALTHY.updatedAt,
        ...(espn?.bodyPart || sleeper?.bodyPart ? { bodyPart: espn?.bodyPart || sleeper?.bodyPart } : {}),
        ...(espn?.note || sleeper?.note ? { note: espn?.note || sleeper?.note } : {}),
      }
    } else if (sleeperReserve) {
      next = {
        status: sleeperReserve,
        source: 'sleeper',
        updatedAt: new Date().toISOString(),
        ...(sleeper?.bodyPart ? { bodyPart: sleeper.bodyPart } : {}),
        ...(sleeper?.note ? { note: sleeper.note } : {}),
      }
    } else if (espnStatus === 'ACT') {
      next = snapshotReserve
    } else if (!espnRows && snapshot) {
      next = snapshot
    } else if (!espnRows && (sleeperInj === 'Q' || sleeperInj === 'D' || sleeperInj === 'O')) {
      next = {
        status: sleeperInj,
        source: 'sleeper',
        updatedAt: new Date().toISOString(),
        ...(sleeper?.bodyPart ? { bodyPart: sleeper.bodyPart } : {}),
        ...(sleeper?.note ? { note: sleeper.note } : {}),
      }
    } else if (sleeper && !sleeperInj) {
      next = snapshotReserve
    }

    if (next && next.status !== 'ACT') records[player.id] = next
    else delete records[player.id]
  }
  return records
}

export async function refreshInjuries(): Promise<Record<string, InjuryRecord>> {
  const cached = readCache()
  if (cached) return cached

  let espnRows: EspnInjuryRow[] | null = null
  let sleeperRows: SleeperInjuryRow[] | null = null

  try {
    espnRows = parseEspn(await fetchJson(ESPN_INJURIES))
  } catch {
    espnRows = null
  }

  if (!espnRows) {
    try {
      sleeperRows = parseSleeper(await fetchJson(SLEEPER_PLAYERS))
    } catch {
      sleeperRows = null
    }
  }

  if (!espnRows && !sleeperRows) {
    return { ...INJURY_SNAPSHOT }
  }

  const records = mergeLive(espnRows, sleeperRows)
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
