import { samplePlayerPoints } from './projections'
import type { PlayerProjection } from './types'

export const COMPARE_TRIALS = 10000
export const COMPARE_MIN_PLAYERS = 2
export const COMPARE_MAX_PLAYERS = 4

export type CompareSortKey = 'avg' | 'floor' | 'ceiling'
export type CompareVerdictId = 'start' | 'lean' | 'close'

export interface PlayerCompareRow {
  playerId: string
  rank: number
  avg: number
  median: number
  floor: number
  ceiling: number
  firstPlaceRate: number
}

export interface CompareVerdict {
  id: CompareVerdictId
  label: 'Start' | 'Lean' | 'Close call'
  tone: 'good' | 'caution' | 'muted'
  playerId: string
  subtitle: string
}

export interface PlayerCompareSuccess {
  ok: true
  trials: number
  week: number
  rows: PlayerCompareRow[]
}

export interface PlayerCompareFailure {
  ok: false
  error: string
}

export type PlayerCompareResult = PlayerCompareSuccess | PlayerCompareFailure

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)))
  return sorted[index] ?? 0
}

export function validateCompareIds(playerIds: Array<string | null | undefined>): PlayerCompareFailure | { ok: true; ids: string[] } {
  const ids = playerIds.map((id) => (id ?? '').trim()).filter(Boolean)
  if (ids.length < COMPARE_MIN_PLAYERS) {
    return { ok: false, error: 'Pick at least 2 players to compare.' }
  }
  if (ids.length > COMPARE_MAX_PLAYERS) {
    return { ok: false, error: 'Compare up to 4 players at a time.' }
  }
  if (new Set(ids).size !== ids.length) {
    return { ok: false, error: 'Each player can only be picked once.' }
  }
  return { ok: true, ids }
}

export function runPlayerCompare(
  playerIds: Array<string | null | undefined>,
  projections: Map<string, PlayerProjection>,
  trials = COMPARE_TRIALS,
  seed = 2026,
  unavailableIds: Set<string> = new Set(),
): PlayerCompareResult {
  const validated = validateCompareIds(playerIds)
  if (!validated.ok) return validated

  const prepared: PlayerProjection[] = []
  for (const id of validated.ids) {
    const proj = projections.get(id)
    if (!proj) {
      return { ok: false, error: `Missing projection for ${id}.` }
    }
    prepared.push(proj)
  }

  const weeks = new Set(prepared.map((proj) => proj.week))
  if (weeks.size !== 1) {
    return { ok: false, error: 'All compared players must use the same week.' }
  }

  const count = prepared.length
  const samples = prepared.map(() => new Array<number>(trials))
  const sums = new Array<number>(count).fill(0)
  const firsts = new Array<number>(count).fill(0)
  const rng = mulberry32(seed)

  for (let trial = 0; trial < trials; trial += 1) {
    let best = -Infinity
    const scores = new Array<number>(count)
    for (let i = 0; i < count; i += 1) {
      const proj = prepared[i]
      if (!proj) continue
      const points = unavailableIds.has(proj.player.id) ? 0 : samplePlayerPoints(proj, rng)
      scores[i] = points
      samples[i][trial] = points
      sums[i] += points
      if (points > best) best = points
    }
    const winners: number[] = []
    for (let i = 0; i < count; i += 1) {
      if (Math.abs(scores[i] - best) <= 0.05) winners.push(i)
    }
    const share = 1 / Math.max(winners.length, 1)
    for (const winner of winners) firsts[winner] += share
  }

  const rows: PlayerCompareRow[] = prepared.map((proj, index) => {
    const sorted = [...samples[index]].sort((a, b) => a - b)
    return {
      playerId: proj.player.id,
      rank: 0,
      avg: sums[index] / trials,
      median: percentile(sorted, 0.5),
      floor: percentile(sorted, 0.15),
      ceiling: percentile(sorted, 0.85),
      firstPlaceRate: firsts[index] / trials,
    }
  })

  rows.sort((a, b) => {
    if (b.avg !== a.avg) return b.avg - a.avg
    if (b.firstPlaceRate !== a.firstPlaceRate) return b.firstPlaceRate - a.firstPlaceRate
    return a.playerId.localeCompare(b.playerId)
  })
  rows.forEach((row, index) => {
    row.rank = index + 1
  })

  return {
    ok: true,
    trials,
    week: prepared[0]?.week ?? 0,
    rows,
  }
}

function sortValue(row: PlayerCompareRow, key: CompareSortKey): number {
  if (key === 'floor') return row.floor
  if (key === 'ceiling') return row.ceiling
  return row.avg
}

export function sortCompareRows(rows: PlayerCompareRow[], key: CompareSortKey): PlayerCompareRow[] {
  return [...rows]
    .sort((a, b) => {
      const delta = sortValue(b, key) - sortValue(a, key)
      if (delta !== 0) return delta
      if (b.avg !== a.avg) return b.avg - a.avg
      return a.playerId.localeCompare(b.playerId)
    })
    .map((row, index) => ({ ...row, rank: index + 1 }))
}

/** Match the 1-decimal projection shown on Start/Sit cards. */
export function displayedComparePoints(points: number): number {
  return Number(points.toFixed(1))
}

export function highestProjectedIds(
  playerIds: Array<string | null | undefined>,
  projections: Map<string, PlayerProjection>,
): string[] {
  const ids = playerIds.map((id) => (id ?? '').trim()).filter(Boolean)
  if (ids.length < COMPARE_MIN_PLAYERS) return []

  const scored: Array<{ id: string; points: number }> = []
  for (const id of ids) {
    const proj = projections.get(id)
    if (!proj) continue
    scored.push({
      id,
      points: displayedComparePoints(proj.bye ? 0 : proj.points),
    })
  }
  if (scored.length < COMPARE_MIN_PLAYERS) return []

  const max = Math.max(...scored.map((row) => row.points))
  return scored.filter((row) => row.points === max).map((row) => row.id)
}

export function topProjectionBadgeLabel(tied: boolean): string {
  return tied ? 'Tied · Highest Proj.' : 'Top Projection'
}

export function simLeaderOutsideProjectionLead(
  projectionLeaderIds: string[],
  rows: PlayerCompareRow[],
): boolean {
  if (projectionLeaderIds.length === 0 || rows.length < COMPARE_MIN_PLAYERS) return false
  const simLeader = sortCompareRows(rows, 'avg')[0]
  return Boolean(simLeader && !projectionLeaderIds.includes(simLeader.playerId))
}

export function compareVerdict(
  rows: PlayerCompareRow[],
  names: Record<string, string> = {},
): CompareVerdict | null {
  if (rows.length < 2) return null
  const ranked = sortCompareRows(rows, 'avg')
  const leader = ranked[0]
  const runnerUp = ranked[1]
  if (!leader || !runnerUp) return null
  const leadPct = leader.firstPlaceRate
  const margin = leadPct - runnerUp.firstPlaceRate
  const name = names[leader.playerId] ?? 'the top player'

  let id: CompareVerdictId = 'close'
  if (ranked.length === 2) {
    if (leadPct >= 0.62) id = 'start'
    else if (leadPct >= 0.55) id = 'lean'
  } else if (leadPct >= 0.5 || margin >= 0.15) {
    id = 'start'
  } else if (margin >= 0.07) {
    id = 'lean'
  }

  if (id === 'start') {
    return { id, label: 'Start', tone: 'good', playerId: leader.playerId, subtitle: `Clear start edge for ${name}.` }
  }
  if (id === 'lean') {
    return { id, label: 'Lean', tone: 'caution', playerId: leader.playerId, subtitle: `Slight lean toward ${name}.` }
  }
  return {
    id,
    label: 'Close call',
    tone: 'muted',
    playerId: leader.playerId,
    subtitle: 'Close call — tough one to call.',
  }
}
