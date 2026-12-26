import { PLAYERS } from '../data/players'
import { TEAMS } from '../data/teams'
import { normalizeName } from './names'
import type { Player, Position } from './types'

export interface OcrMatchHints {
  team?: string | null
  pos?: Position | null
  slot?: string | null
}

export interface OcrNameMatch {
  player: Player | null
  confidence: number
  candidates: Player[]
  ambiguous: boolean
}

const SUFFIX = /\b(jr|sr|ii|iii|iv|v)\b/g

const TEAM_ALIASES = new Map<string, string>()
for (const team of Object.values(TEAMS)) {
  TEAM_ALIASES.set(team.abbr.toLowerCase(), team.abbr)
  TEAM_ALIASES.set(normalizeName(team.name), team.abbr)
  TEAM_ALIASES.set(normalizeName(`${team.city} ${team.name}`), team.abbr)
  TEAM_ALIASES.set(normalizeName(team.city), team.abbr)
}
TEAM_ALIASES.set('jac', 'JAX')
TEAM_ALIASES.set('wsh', 'WAS')
TEAM_ALIASES.set('la', 'LAR')
TEAM_ALIASES.set('niners', 'SF')
TEAM_ALIASES.set('49ers', 'SF')
TEAM_ALIASES.set('bucs', 'TB')
TEAM_ALIASES.set('pats', 'NE')

const DST_BY_ALIAS = new Map<string, Player>()

interface IndexedPlayer {
  player: Player
  first: string
  firstInitial: string
  last: string
  lastCompact: string
  full: string
}

function lastNameOf(full: string): { first: string; last: string } {
  const parts = normalizeName(full).split(' ').filter(Boolean)
  if (parts.length === 0) return { first: '', last: '' }
  if (parts.length === 1) return { first: parts[0], last: parts[0] }
  const lastParts = parts[parts.length - 2] === 'st' ? parts.slice(-2) : parts.slice(-1)
  return { first: parts[0], last: lastParts.join(' ') }
}

let INDEX: IndexedPlayer[] = []

export function rebuildOcrIndex(): void {
  DST_BY_ALIAS.clear()
  for (const player of PLAYERS) {
    if (player.pos !== 'DST') continue
    const team = TEAMS[player.team]
    const aliases = [
      player.team,
      player.name,
      `${player.team} dst`,
      `${player.team} def`,
      `${player.team} d st`,
      team?.name ?? '',
      team ? `${team.name} dst` : '',
      team ? `${team.name} d st` : '',
      team ? `${team.city} ${team.name}` : '',
      team ? `${team.city} dst` : '',
    ]
    for (const alias of aliases) {
      const key = normalizeName(alias)
      if (key) DST_BY_ALIAS.set(key, player)
    }
  }
  INDEX = PLAYERS.filter((player) => player.pos !== 'DST').map((player) => {
    const { first, last } = lastNameOf(player.name)
    return {
      player,
      first,
      firstInitial: first[0] ?? '',
      last,
      lastCompact: last.replace(/\s+/g, ''),
      full: normalizeName(player.name),
    }
  })
}

rebuildOcrIndex()

export function hintTeam(token: string): string | null {
  const key = normalizeName(token)
  if (!key) return null
  return TEAM_ALIASES.get(key) ?? TEAM_ALIASES.get(token.toLowerCase()) ?? null
}

export function hintPos(token: string): Position | null {
  const value = token.toLowerCase().replace(/[^a-z/]/g, '')
  if (value === 'qb') return 'QB'
  if (value === 'rb') return 'RB'
  if (value === 'wr') return 'WR'
  if (value === 'te') return 'TE'
  if (value === 'k' || value === 'pk') return 'K'
  if (value === 'def' || value === 'dst' || value === 'd/st') return 'DST'
  return null
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const prev = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 0; i < a.length; i += 1) {
    let last = i
    prev[0] = i + 1
    for (let j = 0; j < b.length; j += 1) {
      const next = a[i] === b[j] ? last : Math.min(last, prev[j], prev[j + 1]) + 1
      last = prev[j + 1]
      prev[j + 1] = next
    }
  }
  return prev[b.length]
}

function applyHints(candidates: IndexedPlayer[], hints: OcrMatchHints): IndexedPlayer[] {
  let next = candidates
  if (hints.pos && hints.pos !== 'DST') {
    const posHits = next.filter((row) => row.player.pos === hints.pos)
    if (posHits.length > 0) next = posHits
  }
  if (hints.team) {
    const team = hints.team.toUpperCase()
    const teamHits = next.filter((row) => row.player.team === team)
    if (teamHits.length > 0) next = teamHits
  }
  return next
}

function usageScore(player: Player): number {
  const stats = player.stats
  return stats.rushYds + stats.recYds + stats.rec * 8 + stats.passYds * 0.04 + stats.rushTD * 12 + stats.recTD * 12
}

function uniqueOrAmbiguous(candidates: IndexedPlayer[], confidence: number, hints: OcrMatchHints = {}): OcrNameMatch {
  const players = candidates.map((row) => row.player)
  if (players.length === 1) {
    return { player: players[0], confidence, candidates: players, ambiguous: false }
  }
  if (players.length > 1) {
    const ranked = [...candidates].sort((a, b) => usageScore(b.player) - usageScore(a.player))
    const top = usageScore(ranked[0].player)
    const next = usageScore(ranked[1].player)
    const hinted = Boolean(hints.team || hints.pos)
    if ((hinted || players.length === 2) && top > 0 && top >= next * 1.35) {
      return { player: ranked[0].player, confidence: Math.min(confidence, 0.86), candidates: players, ambiguous: false }
    }
    return { player: null, confidence: 0, candidates: players, ambiguous: true }
  }
  return { player: null, confidence: 0, candidates: [], ambiguous: false }
}

function parseAbbreviated(raw: string): { initial: string; last: string; truncated: boolean } | null {
  const cleaned = raw.replace(/[.…]+$/g, '').replace(/\s+/g, ' ').trim()
  const truncated = /[.…]$/.test(raw.trim()) || /\.\.\.$/.test(raw.trim())
  const stripMeta = (value: string) => normalizeName(value.replace(/\b(ARI|ATL|BAL|BUF|CAR|CHI|CIN|CLE|DAL|DEN|DET|GB|HOU|IND|JAX|JAC|KC|LV|LAC|LAR|MIA|MIN|NE|NO|NYG|NYJ|PHI|PIT|SF|SEA|TB|TEN|WAS|WSH|QB|RB|WR|TE|K|DEF|DST)\b/gi, ' '))
  const dotted = cleaned.match(/^([A-Za-z])\.\s*(.+)$/) ?? cleaned.match(/^([A-Za-z])\.([A-Za-z].+)$/)
  if (dotted) {
    return { initial: dotted[1].toLowerCase(), last: stripMeta(dotted[2]), truncated }
  }
  const spaced = cleaned.match(/^([A-Za-z])\s+([A-Za-z].+)$/)
  if (spaced && spaced[1].length === 1) {
    return { initial: spaced[1].toLowerCase(), last: stripMeta(spaced[2]), truncated }
  }
  return null
}

function lastNameMatches(candidate: IndexedPlayer, last: string, truncated: boolean): boolean {
  if (!last) return false
  if (candidate.last === last || candidate.lastCompact === last.replace(/\s+/g, '')) return true
  if (truncated && last.length >= 5) {
    return candidate.last.startsWith(last) || candidate.lastCompact.startsWith(last.replace(/\s+/g, ''))
  }
  if (last.length >= 6) {
    const distance = Math.min(
      editDistance(candidate.last, last),
      editDistance(candidate.lastCompact, last.replace(/\s+/g, '')),
    )
    return distance <= 1
  }
  return false
}

export function matchDefense(raw: string, hints: OcrMatchHints = {}): OcrNameMatch {
  const key = normalizeName(raw.replace(/\b(d\/st|dst|def|defense)\b/gi, ' '))
  if (!key) return { player: null, confidence: 0, candidates: [], ambiguous: false }
  const exact = DST_BY_ALIAS.get(key) ?? DST_BY_ALIAS.get(`${key} dst`)
  if (exact) return { player: exact, confidence: 0.96, candidates: [exact], ambiguous: false }
  if (hints.team) {
    const byTeam = PLAYERS.find((player) => player.pos === 'DST' && player.team === hints.team?.toUpperCase())
    if (byTeam) return { player: byTeam, confidence: 0.9, candidates: [byTeam], ambiguous: false }
  }
  return { player: null, confidence: 0, candidates: [], ambiguous: false }
}

export function matchOcrName(rawName: string, hints: OcrMatchHints = {}): OcrNameMatch {
  const raw = rawName.replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim()
  if (!raw) return { player: null, confidence: 0, candidates: [], ambiguous: false }

  const looksLikeDst = hints.pos === 'DST' || /\b(d\/st|dst|def|defense)\b/i.test(rawName)
  if (looksLikeDst) {
    const dst = matchDefense(rawName, hints)
    if (dst.player) return dst
  }

  const key = normalizeName(raw)
  if (!key || key.length <= 2) return { player: null, confidence: 0, candidates: [], ambiguous: false }

  const exact = INDEX.filter((row) => row.full === key)
  if (exact.length > 0) return uniqueOrAmbiguous(applyHints(exact, hints), 0.99, hints)

  const abbreviated = parseAbbreviated(raw)
  if (abbreviated?.last) {
    const hits = INDEX.filter((row) => row.firstInitial === abbreviated.initial && lastNameMatches(row, abbreviated.last, abbreviated.truncated))
    if (hits.length > 0) {
      const hinted = applyHints(hits, hints)
      const confidence = abbreviated.truncated ? 0.78 : hinted.length === 1 && hits.length > 1 ? 0.9 : 0.93
      return uniqueOrAmbiguous(hinted, confidence, hints)
    }
  }

  const lastOnly = lastNameOf(raw)
  if (!raw.includes(' ') && lastOnly.last.length >= 5) {
    const hits = INDEX.filter((row) => lastNameMatches(row, lastOnly.last, false))
    if (hits.length > 0) return uniqueOrAmbiguous(applyHints(hits, hints), 0.8, hints)
  }

  if (key.length >= 6) {
    const fuzzy = INDEX.filter((row) => {
      if (row.full[0] !== key[0]) return false
      const maxDistance = key.length >= 12 ? 2 : 1
      if (Math.abs(row.full.length - key.length) > maxDistance) return false
      return editDistance(row.full, key) <= maxDistance
    })
    if (fuzzy.length > 0) return uniqueOrAmbiguous(applyHints(fuzzy, hints), 0.74, hints)
  }

  const compact = key.replace(/\s+/g, '')
  if (compact.length >= 8) {
    const compactHits = INDEX.filter((row) => {
      const target = row.full.replace(/\s+/g, '')
      const maxDistance = target.length >= 12 ? 2 : 1
      return Math.abs(target.length - compact.length) <= maxDistance && editDistance(target, compact) <= maxDistance
    })
    if (compactHits.length > 0) return uniqueOrAmbiguous(applyHints(compactHits, hints), 0.72, hints)

    const suffixHits = INDEX.filter((row) => {
      if (row.lastCompact.length < 6) return false
      for (let size = row.lastCompact.length - 1; size <= row.lastCompact.length + 1; size += 1) {
        if (size < 5 || size > compact.length) continue
        const slice = compact.slice(-size)
        const allowed = row.lastCompact.length >= 7 ? 2 : 1
        if (editDistance(slice, row.lastCompact) <= allowed) return true
      }
      return false
    })
    if (suffixHits.length > 0) return uniqueOrAmbiguous(applyHints(suffixHits, hints), 0.7, hints)
  }

  return { player: null, confidence: 0, candidates: [], ambiguous: false }
}

export function teamFromText(text: string): string | null {
  const tokens = text.split(/[^A-Za-z0-9]+/).filter(Boolean)
  for (const token of tokens) {
    const team = hintTeam(token)
    if (team) return team
  }
  const key = normalizeName(text)
  return TEAM_ALIASES.get(key) ?? null
}
