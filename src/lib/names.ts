import { PLAYERS } from '../data/players'
import { TEAMS } from '../data/teams'
import type { Player, Position } from './types'

const SUFFIX = /\b(jr|sr|ii|iii|iv|v)\b/g

export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(SUFFIX, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const DST_ALIASES = new Map<string, Player>()
const NAME_ALIASES: Record<string, string> = {
  'chig okonkwo': 'chigoziem okonkwo',
}
const BY_NAME = new Map<string, Player[]>()

export function rebuildNameIndex(): void {
  DST_ALIASES.clear()
  BY_NAME.clear()
  for (const player of PLAYERS) {
    if (player.pos !== 'DST') continue
    const team = TEAMS[player.team]
    const aliases = [
      player.team,
      player.name,
      `${player.team} dst`,
      `${player.team} def`,
      `${player.team} d st`,
      team ? team.name : '',
      team ? `${team.name} dst` : '',
      team ? `${team.city} ${team.name}` : '',
      team ? `${team.city} dst` : '',
    ]
    for (const alias of aliases) {
      const key = normalizeName(alias)
      if (key) DST_ALIASES.set(key, player)
    }
  }
  for (const player of PLAYERS) {
    const key = normalizeName(player.name)
    const list = BY_NAME.get(key) ?? []
    list.push(player)
    BY_NAME.set(key, list)
  }
  for (const [alias, canonical] of Object.entries(NAME_ALIASES)) {
    const players = BY_NAME.get(canonical)
    if (players) BY_NAME.set(alias, players)
  }
}

rebuildNameIndex()

export function matchPlayer(rawName: string, hintTeam?: string | null, hintPos?: Position | null): Player | null {
  const key = normalizeName(rawName)
  if (!key) return null

  const dst = DST_ALIASES.get(key)
  if (dst) return dst

  const exact = BY_NAME.get(key)
  if (exact?.length === 1) return exact[0]
  if (exact && exact.length > 1) {
    const teamHit = hintTeam ? exact.find((player) => player.team === hintTeam.toUpperCase()) : null
    const posHit = hintPos ? exact.find((player) => player.pos === hintPos) : null
    return teamHit ?? posHit ?? exact[0]
  }

  const dstLoose = [...DST_ALIASES.entries()].find(([alias]) => key.includes(alias) || alias.includes(key))
  if (dstLoose && (hintPos === 'DST' || /dst|d\/st|def|defense/.test(rawName.toLowerCase()))) {
    return dstLoose[1]
  }

  const contains = PLAYERS.filter((player) => {
    const name = normalizeName(player.name)
    return name === key || name.includes(key) || key.includes(name)
  })
  if (contains.length === 1) return contains[0]
  if (contains.length > 1) {
    const teamHit = hintTeam ? contains.find((player) => player.team === hintTeam.toUpperCase()) : null
    const posHit = hintPos ? contains.find((player) => player.pos === hintPos) : null
    return teamHit ?? posHit ?? contains[0]
  }
  return null
}

export function matchPlayerList(
  names: { name: string; team?: string | null; pos?: Position | null }[],
): { matched: Player[]; unmatched: string[] } {
  const matched: Player[] = []
  const unmatched: string[] = []
  const used = new Set<string>()
  for (const row of names) {
    const player = matchPlayer(row.name, row.team, row.pos)
    if (player && !used.has(player.id)) {
      matched.push(player)
      used.add(player.id)
    } else if (!player) {
      unmatched.push(row.name)
    }
  }
  return { matched, unmatched }
}
