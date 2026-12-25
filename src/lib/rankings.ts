import { PLAYERS } from '../data/players'
import { teamLabel } from '../data/teams'
import { isUnavailable } from './injuries'
import { matchupGrade, projectPlayer } from './projections'
import { emptyStats, scorePlayer } from './scoring'
import type {
  InjuryRecord,
  MatchupGrade,
  Player,
  PlayerProjection,
  PosFilter,
  Position,
  ScoringSettings,
  StatLine,
} from './types'

export const ROS_LAST_WEEK = 18

export type RankingsHorizon = 'week' | 'ros'
export type RankingsSortKey = 'rank' | 'proj' | 'floor' | 'ceiling' | 'median'

export interface RankingsMatchup {
  bye: boolean
  games: number
  opponents: string[]
  avgOppRank: number | null
  grade: MatchupGrade | null
  label: string
  badgeClass: string
}

export interface RankingsRow {
  player: Player
  points: number
  floor: number
  median: number
  ceiling: number
  stats: StatLine
  bye: boolean
  weekly: PlayerProjection
  matchup: RankingsMatchup
  unavailable: boolean
}

export interface RankingsQuery {
  week: number
  scoring: ScoringSettings
  horizon: RankingsHorizon
  posFilter: PosFilter
  query: string
  hideUnavailable: boolean
  sortKey: RankingsSortKey
  liveInjuries: Record<string, InjuryRecord> | null
  injuryFor: (playerId: string, live: Record<string, InjuryRecord> | null) => InjuryRecord
}

export function remainingWeeks(week: number): number[] {
  const start = Math.min(ROS_LAST_WEEK, Math.max(1, Math.round(week)))
  const weeks: number[] = []
  for (let next = start; next <= ROS_LAST_WEEK; next += 1) weeks.push(next)
  return weeks
}

export function rosRangeLabel(week: number): string {
  const weeks = remainingWeeks(week)
  if (weeks.length <= 1) return `Week ${weeks[0] ?? ROS_LAST_WEEK}`
  return `Weeks ${weeks[0]}–${weeks[weeks.length - 1]}`
}

export function rosCaption(week: number): string {
  const weeks = remainingWeeks(week)
  if (weeks.length <= 1) {
    return `Simulator Week ${weeks[0] ?? ROS_LAST_WEEK} projection — no remaining weeks after 18`
  }
  return `Simulator sum of remaining weeks ${weeks[0]}–${weeks[weeks.length - 1]}`
}

export function weeklyCaption(week: number): string {
  return `Week ${week} simulator projections`
}

function addStats(target: StatLine, extra: StatLine) {
  ;(Object.keys(target) as (keyof StatLine)[]).forEach((key) => {
    target[key] += extra[key]
  })
}

function weeklyMatchup(proj: PlayerProjection): RankingsMatchup {
  if (proj.bye) {
    return {
      bye: true,
      games: 0,
      opponents: [],
      avgOppRank: null,
      grade: null,
      label: 'BYE',
      badgeClass: 'tough',
    }
  }
  const side = proj.home ? 'vs' : '@'
  const pos = proj.player.pos === 'DST' ? 'D/ST' : proj.player.pos
  return {
    bye: false,
    games: 1,
    opponents: proj.opponent ? [proj.opponent] : [],
    avgOppRank: proj.oppRank,
    grade: proj.grade,
    label: `${side} ${proj.opponent} · #${proj.oppRank} vs ${pos}`,
    badgeClass: proj.grade ? proj.grade.toLowerCase() : 'tough',
  }
}

function rosMatchup(week: number, weekly: PlayerProjection[]): RankingsMatchup {
  const opponents: string[] = []
  const ranks: number[] = []
  for (const proj of weekly) {
    if (proj.bye || !proj.opponent || proj.oppRank == null) continue
    const side = proj.home ? 'vs' : '@'
    opponents.push(`${side} ${proj.opponent}`)
    ranks.push(proj.oppRank)
  }
  if (opponents.length === 0) {
    return {
      bye: true,
      games: 0,
      opponents: [],
      avgOppRank: null,
      grade: null,
      label: remainingWeeks(week).length <= 1 ? 'BYE' : 'BYE remaining',
      badgeClass: 'tough',
    }
  }
  const avgOppRank = ranks.reduce((sum, rank) => sum + rank, 0) / ranks.length
  const rounded = Math.round(avgOppRank)
  const grade = matchupGrade(rounded)
  const games = opponents.length
  const preview = opponents.slice(0, 3).join(', ')
  const extra = opponents.length > 3 ? ` +${opponents.length - 3}` : ''
  return {
    bye: false,
    games,
    opponents,
    avgOppRank,
    grade,
    label: `${games} wk${games === 1 ? '' : 's'} · ${preview}${extra} · avg #${rounded}`,
    badgeClass: grade.toLowerCase(),
  }
}

export function projectRosPlayer(
  player: Player,
  week: number,
  scoring: ScoringSettings,
): { points: number; floor: number; median: number; ceiling: number; stats: StatLine; weekly: PlayerProjection[] } {
  const weeks = remainingWeeks(week)
  const weekly = weeks.map((nextWeek) => projectPlayer(player, nextWeek, scoring))
  const stats = emptyStats()
  let points = 0
  let floor = 0
  let median = 0
  let ceiling = 0
  for (const proj of weekly) {
    addStats(stats, proj.stats)
    points += proj.points
    floor += proj.floor
    median += proj.median
    ceiling += proj.ceiling
  }
  stats.dstPts = player.pos === 'DST' ? scorePlayer(player, stats, scoring) : 0
  return { points, floor, median, ceiling, stats, weekly }
}

export function rosPointsForPlayer(player: Player, week: number, scoring: ScoringSettings): number {
  return projectRosPlayer(player, week, scoring).points
}

function matchesPosition(player: Player, posFilter: PosFilter): boolean {
  if (posFilter === 'ALL') return true
  if (posFilter === 'FLEX') return player.pos === 'RB' || player.pos === 'WR' || player.pos === 'TE'
  return player.pos === posFilter
}

function matchesQuery(player: Player, query: string, injury: InjuryRecord): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return (
    player.name.toLowerCase().includes(needle) ||
    player.team.toLowerCase().includes(needle) ||
    teamLabel(player.team).toLowerCase().includes(needle) ||
    player.pos.toLowerCase().includes(needle) ||
    (player.pos === 'DST' && 'd/st'.includes(needle)) ||
    injury.status.toLowerCase().includes(needle)
  )
}

function sortValue(row: RankingsRow, sortKey: RankingsSortKey): number {
  if (sortKey === 'floor') return row.floor
  if (sortKey === 'ceiling') return row.ceiling
  if (sortKey === 'median') return row.median
  return row.points
}

function tierCount(size: number): number {
  if (size <= 2) return 1
  if (size <= 6) return 2
  if (size <= 12) return 3
  if (size <= 24) return 4
  if (size <= 40) return 5
  if (size <= 90) return 6
  if (size <= 180) return 7
  return 8
}

function jenksBreaks(dataAsc: number[], classCount: number): number[] {
  const n = dataAsc.length
  const lower = Array.from({ length: n + 1 }, () => Array<number>(classCount + 1).fill(0))
  const variance = Array.from({ length: n + 1 }, () => Array<number>(classCount + 1).fill(0))
  for (let i = 1; i <= classCount; i += 1) {
    lower[1][i] = 1
    variance[1][i] = 0
    for (let j = 2; j <= n; j += 1) variance[j][i] = Number.POSITIVE_INFINITY
  }

  let sumSquares = 0
  for (let length = 2; length <= n; length += 1) {
    let sum = 0
    let sumSq = 0
    let weight = 0
    for (let m = 1; m <= length; m += 1) {
      const index = length - m + 1
      const value = dataAsc[index - 1] ?? 0
      sumSq += value * value
      sum += value
      weight += 1
      sumSquares = sumSq - (sum * sum) / weight
      const previous = index - 1
      if (previous !== 0) {
        for (let klass = 2; klass <= classCount; klass += 1) {
          if (variance[length][klass] >= sumSquares + variance[previous][klass - 1]) {
            lower[length][klass] = index
            variance[length][klass] = sumSquares + variance[previous][klass - 1]
          }
        }
      }
    }
    lower[length][1] = 1
    variance[length][1] = sumSquares
  }

  const breaks = Array<number>(classCount + 1).fill(0)
  breaks[classCount] = dataAsc[n - 1] ?? 0
  breaks[0] = dataAsc[0] ?? 0
  let cursor = n
  for (let klass = classCount; klass >= 2; klass -= 1) {
    const id = Math.max(0, (lower[cursor]?.[klass] ?? 1) - 2)
    breaks[klass - 1] = dataAsc[id] ?? 0
    cursor = (lower[cursor]?.[klass] ?? 1) - 1
  }
  return breaks
}

export function assignTiers(values: number[]): number[] {
  if (values.length === 0) return []
  if (values.length === 1) return [1]

  const unique = new Set(values.map((value) => value.toFixed(4))).size
  const classCount = Math.min(tierCount(values.length), unique, values.length)
  if (classCount <= 1) return values.map(() => 1)

  const ascending = [...values].reverse()
  const breaks = jenksBreaks(ascending, classCount)
  return values.map((value) => {
    for (let klass = classCount; klass >= 1; klass -= 1) {
      const floor = breaks[klass - 1] ?? Number.NEGATIVE_INFINITY
      if (value + 1e-9 >= floor) return classCount - klass + 1
    }
    return classCount
  })
}

export function buildRankingsRows(
  week: number,
  scoring: ScoringSettings,
  horizon: RankingsHorizon,
  liveInjuries: Record<string, InjuryRecord> | null,
  injuryLookup: RankingsQuery['injuryFor'],
): RankingsRow[] {
  return PLAYERS.map((player) => {
    const injury = injuryLookup(player.id, liveInjuries)
    const unavailable = isUnavailable(injury.status)
    if (horizon === 'week') {
      const weekly = projectPlayer(player, week, scoring)
      return {
        player,
        points: weekly.points,
        floor: weekly.floor,
        median: weekly.median,
        ceiling: weekly.ceiling,
        stats: weekly.stats,
        bye: weekly.bye,
        weekly,
        matchup: weeklyMatchup(weekly),
        unavailable,
      }
    }

    const ros = projectRosPlayer(player, week, scoring)
    const current = ros.weekly[0] ?? projectPlayer(player, week, scoring)
    return {
      player,
      points: ros.points,
      floor: ros.floor,
      median: ros.median,
      ceiling: ros.ceiling,
      stats: ros.stats,
      bye: ros.points <= 0 && ros.weekly.every((proj) => proj.bye),
      weekly: current,
      matchup: rosMatchup(week, ros.weekly),
      unavailable,
    }
  })
}

export function filterAndSortRankings(rows: RankingsRow[], query: RankingsQuery): RankingsRow[] {
  const searching = query.query.trim().length > 0
  const filtered = rows.filter((row) => {
    if (!matchesPosition(row.player, query.posFilter)) return false
    const injury = query.injuryFor(row.player.id, query.liveInjuries)
    if (!matchesQuery(row.player, query.query, injury)) return false
    if (query.hideUnavailable && row.unavailable && !searching) return false
    return true
  })

  filtered.sort((a, b) => {
    if (!searching && a.unavailable !== b.unavailable) return a.unavailable ? 1 : -1
    const delta = sortValue(b, query.sortKey) - sortValue(a, query.sortKey)
    if (delta !== 0) return delta
    return a.player.name.localeCompare(b.player.name)
  })
  return filtered
}

export function rankingsWithTiers(rows: RankingsRow[], sortKey: RankingsSortKey): Array<RankingsRow & { rank: number; tier: number }> {
  const values = rows.map((row) => sortValue(row, sortKey))
  const tiers = assignTiers(values)
  return rows.map((row, index) => ({
    ...row,
    rank: index + 1,
    tier: tiers[index] ?? 1,
  }))
}

export function pillProjection(row: RankingsRow, week: number): PlayerProjection {
  return {
    ...row.weekly,
    week,
    bye: row.bye,
    stats: row.stats,
    points: row.points,
    floor: row.floor,
    median: row.median,
    ceiling: row.ceiling,
  }
}

export function flexPositions(): Position[] {
  return ['RB', 'WR', 'TE']
}
