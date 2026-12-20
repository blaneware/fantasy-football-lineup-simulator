import { matchPlayer } from './names'
import type { Player, Position } from './types'

const SLOT_TOKENS = new Set([
  'qb', 'rb', 'wr', 'te', 'k', 'pk', 'def', 'dst', 'd/st', 'flex', 'w/r/t', 'w/r', 'w/t',
  'superflex', 'sflex', 'sf', 'op', 'bn', 'bench', 'ir', 'util',
])

const NOISE = new Set([
  'q', 'o', 'out', 'd', 'dtd', 'ir', 'pup', 'sus', 'na', 'bye', 'p', 'prob', 'questionable',
  'doubtful', 'active', 'inactive', 'final', 'pm', 'am', 'est', 'edt', 'cst', 'pt',
])

const TEAM_IDS = new Set([
  'ari', 'atl', 'bal', 'buf', 'car', 'chi', 'cin', 'cle', 'dal', 'den', 'det', 'gb', 'hou',
  'ind', 'jax', 'jac', 'kc', 'lv', 'lac', 'lar', 'la', 'mia', 'min', 'ne', 'no', 'nyg', 'nyj',
  'phi', 'pit', 'sf', 'sea', 'tb', 'ten', 'was', 'wsh',
])

function hintPos(token: string): Position | null {
  const value = token.toLowerCase()
  if (value === 'qb') return 'QB'
  if (value === 'rb') return 'RB'
  if (value === 'wr') return 'WR'
  if (value === 'te') return 'TE'
  if (value === 'k' || value === 'pk') return 'K'
  if (value === 'def' || value === 'dst' || value === 'd/st') return 'DST'
  return null
}

function cleanToken(token: string): string {
  return token.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9./'-]+$/g, '')
}

export function parseRosterPaste(raw: string): { matched: Player[]; unmatched: string[] } {
  const matched: Player[] = []
  const unmatched: string[] = []
  const used = new Set<string>()

  const rows = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  for (const row of rows) {
    const tokens = row.split(/[\t,|]+|\s{2,}/).flatMap((part) => part.split(/\s+/)).map(cleanToken).filter(Boolean)
    if (tokens.length === 0) continue

    let pos: Position | null = null
    let team: string | null = null
    const nameParts: string[] = []

    for (const token of tokens) {
      const lower = token.toLowerCase().replace(/[^a-z0-9/]/g, '')
      if (!lower) continue
      if (SLOT_TOKENS.has(lower) || SLOT_TOKENS.has(token.toLowerCase())) {
        pos = hintPos(token) ?? pos
        continue
      }
      if (TEAM_IDS.has(lower)) {
        team = lower === 'jac' ? 'JAX' : lower === 'wsh' ? 'WAS' : lower === 'la' ? 'LAR' : lower.toUpperCase()
        continue
      }
      if (NOISE.has(lower)) continue
      if (/^[@vs]+$/i.test(token) || /^week\d+$/i.test(token)) continue
      if (/^\d+(\.\d+)?$/.test(token)) continue
      if (/^(vs|@)/i.test(token)) continue
      nameParts.push(token)
    }

    const name = nameParts.join(' ').trim()
    if (!name) continue
    const player = matchPlayer(name, team, pos)
    if (player && !used.has(player.id)) {
      matched.push(player)
      used.add(player.id)
    } else if (!player) {
      unmatched.push(name)
    }
  }

  return { matched, unmatched }
}
