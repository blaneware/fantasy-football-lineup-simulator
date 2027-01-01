import { PLAYERS } from '../data/players'
import { matchupFor } from '../data/schedule'
import { emptyStats } from './scoring'
import { projectPlayer } from './projections'
import type {
  InjuryStatus,
  Player,
  PlayerProjection,
  PosFilter,
  Position,
  ScoringSettings,
  StatLine,
} from './types'

export const LAST_WEEK = 18
export const COMPARE_FROM_RANKINGS_MAX = 4

export type RankHorizon = 'week' | 'ros'
export type RankSortKey = 'rank' | 'proj' | 'floor' | 'ceiling' | 'median'
export type RankSortDir = 'asc' | 'desc'

export interface RemainingSlate {
  week: number
  opponent: string | null
  home: boolean
  bye: boolean
}

export interface RankRow {
  player: Player
  rank: number
  tier: number
  points: number
  floor: number
  median: number
  ceiling: number
  stats: StatLine
  bye: boolean
  weekly: PlayerProjection
  remaining: RemainingSlate[]
  gamesLeft: number
}

export function remainingWeeks(week: number): number[] {
  const start = Math.min(LAST_WEEK, Math.max(1, Math.round(week)))
  const weeks: number[] = []
  for (let next = start; next <= LAST_WEEK; next += 1) weeks.push(next)
  return weeks
}

export function rosHorizonLabel(week: number): string {
  if (week >= LAST_WEEK) return 'Week 18 only'
  return `Simulator sum of remaining weeks ${week}–${LAST_WEEK}`
}

export function rosToggleLabel(week: number): string {
  if (week >= LAST_WEEK) return 'ROS (Week 18)'
  return `ROS (Weeks ${week}–${LAST_WEEK})`
}

export function matchesPosFilter(pos: Position, filter: PosFilter): boolean {
  if (filter === 'ALL') return true
  if (filter === 'FLEX') return pos === 'RB' || pos === 'WR' || pos === 'TE'
  return pos === filter
}

export function isHiddenInjury(status: InjuryStatus, hideOutIr: boolean): boolean {
  if (!hideOutIr) return false
  return status === 'O' || status === 'IR' || status === 'PUP' || status === 'SUS' || status === 'EXEMPT'
}

export function addStats(left: StatLine, right: StatLine): StatLine {
  const next = emptyStats()
  ;(Object.keys(next) as (keyof StatLine)[]).forEach((key) => {
    next[key] = left[key] + right[key]
  })
  return next
}

export function remainingSlate(team: string, week: number): RemainingSlate[] {
  return remainingWeeks(week).map((nextWeek) => {
    const slot = matchupFor(team, nextWeek)
    return {
      week: nextWeek,
      opponent: slot.opponent,
      home: slot.home,
      bye: slot.bye,
    }
  })
}

export function rosMatchupLabel(remaining: RemainingSlate[]): string {
  if (remaining.length === 0) return 'No remaining weeks'
  return remaining
    .map((slot) => {
      if (slot.bye || !slot.opponent) return `W${slot.week} BYE`
      return `W${slot.week} ${slot.home ? 'vs' : '@'} ${slot.opponent}`
    })
    .join(' · ')
}

export function projectRosPlayer(
  player: Player,
  week: number,
  scoring: ScoringSettings,
): Omit<RankRow, 'rank' | 'tier'> {
  const weeks = remainingWeeks(week)
  let points = 0
  let floor = 0
  let median = 0
  let ceiling = 0
  let stats = emptyStats()
  let gamesLeft = 0
  const remaining: RemainingSlate[] = []
  let weekly = projectPlayer(player, weeks[0] ?? week, scoring)

  for (const nextWeek of weeks) {
    const proj = projectPlayer(player, nextWeek, scoring)
    if (nextWeek === (weeks[0] ?? week)) weekly = proj
    remaining.push({
      week: nextWeek,
      opponent: proj.opponent,
      home: proj.home,
      bye: proj.bye,
    })
    if (!proj.bye) gamesLeft += 1
    points += proj.points
    floor += proj.floor
    median += proj.median
    ceiling += proj.ceiling
    stats = addStats(stats, proj.stats)
  }

  return {
    player,
    points,
    floor,
    median,
    ceiling,
    stats,
    bye: gamesLeft === 0,
    weekly,
    remaining,
    gamesLeft,
  }
}

export function weeklyRankRow(player: Player, week: number, scoring: ScoringSettings): Omit<RankRow, 'rank' | 'tier'> {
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
    remaining: remainingSlate(player.team, week).slice(0, 1),
    gamesLeft: weekly.bye ? 0 : 1,
  }
}

export function sortValue(row: Pick<RankRow, 'points' | 'floor' | 'median' | 'ceiling'>, key: RankSortKey): number {
  if (key === 'floor') return row.floor
  if (key === 'ceiling') return row.ceiling
  if (key === 'median') return row.median
  return row.points
}

export function assignTiers(values: number[]): number[] {
  if (values.length === 0) return []
  if (values.length === 1) return [1]

  const drops: number[] = []
  for (let index = 1; index < values.length; index += 1) {
    drops.push(Math.abs(values[index - 1] - values[index]))
  }

  const ordered = [...drops].sort((a, b) => a - b)
  const medianDrop = ordered[Math.floor(ordered.length / 2)] ?? 0
  const meanDrop = drops.reduce((sum, drop) => sum + drop, 0) / drops.length
  const variance = drops.reduce((sum, drop) => sum + (drop - meanDrop) ** 2, 0) / drops.length
  const stdDrop = Math.sqrt(variance)
  const scale = Math.max(Math.abs(values[0] ?? 0), 1)
  const floor = Math.max(0.28, scale * 0.016)
  let threshold = Math.max(floor, medianDrop + stdDrop * 0.9, meanDrop * 1.55)

  const tiersFor = (cut: number): number[] => {
    let tier = 1
    const tiers = [1]
    for (const drop of drops) {
      if (drop >= cut) tier += 1
      tiers.push(tier)
    }
    return tiers
  }

  let tiers = tiersFor(threshold)
  while ((tiers[tiers.length - 1] ?? 1) > 10) {
    threshold *= 1.18
    tiers = tiersFor(threshold)
  }
  return tiers
}

export function buildRankRows(options: {
  week: number
  scoring: ScoringSettings
  horizon: RankHorizon
  filter: PosFilter
  query: string
  hideOutIr: boolean
  sortKey: RankSortKey
  sortDir: RankSortDir
  injuryStatus: (playerId: string) => InjuryStatus
  teamName: (abbr: string) => string
}): RankRow[] {
  const needle = options.query.trim().toLowerCase()
  const rows = PLAYERS.flatMap((player) => {
    if (!matchesPosFilter(player.pos, options.filter)) return []
    if (isHiddenInjury(options.injuryStatus(player.id), options.hideOutIr)) return []
    if (options.hideOutIr && player.team === 'FA') return []
    const base =
      options.horizon === 'ros'
        ? projectRosPlayer(player, options.week, options.scoring)
        : weeklyRankRow(player, options.week, options.scoring)
    if (options.hideOutIr && !options.query.trim() && base.weekly.played) return []
    return [base]
  })

  rows.sort((left, right) => {
    const delta = sortValue(left, options.sortKey) - sortValue(right, options.sortKey)
    if (delta !== 0) return options.sortDir === 'asc' ? delta : -delta
    return left.player.name.localeCompare(right.player.name)
  })

  const values = rows.map((row) => sortValue(row, options.sortKey))
  const tiers = assignTiers(values)
  const ranked = rows.map((row, index) => ({
    ...row,
    rank: index + 1,
    tier: tiers[index] ?? 1,
  }))
  if (!needle) return ranked
  return ranked.filter((row) => {
    const haystack = `${row.player.name} ${row.player.team} ${options.teamName(row.player.team)}`.toLowerCase()
    return haystack.includes(needle)
  })
}

export function projectionFromRankRow(row: RankRow, week: number): PlayerProjection {
  if (row.remaining.length <= 1) return row.weekly
  return {
    player: row.player,
    week,
    bye: row.bye,
    opponent: null,
    home: false,
    oppRank: null,
    grade: null,
    factor: 1,
    stats: row.stats,
    points: row.points,
    floor: row.floor,
    median: row.median,
    ceiling: row.ceiling,
    sigmaSafe: row.player.sigma,
  }
}
