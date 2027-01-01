import { PLAYERS, playerCatalogRevision } from '../data/players'
import { depthChartRevision, depthSortValue } from './depthChart'
import { currentInjuryStatus, injuryRevision, isSeasonEnding, isUnavailable } from './injuries'
import { liveActualsRevision } from './liveActuals'
import { liveProjectionRevision, weekSourceStatLines } from './liveProjections'
import { hubCurrentWeek, isTeamGameComplete } from './nflSchedule'
import { liveScheduleRevisionId } from '../data/schedule'
import { emptyStats, scaleStats, scorePlayer } from './scoring'
import type { InjuryStatus, Player, PlayerProjection, ScoringSettings, StatLine } from './types'

/** Questionable: modest haircut. Doubtful: heavy haircut because the player is unlikely to play. */
export const STATUS_PROJECTION_FACTOR: Record<InjuryStatus, number> = {
  ACT: 1,
  Q: 0.88,
  D: 0.22,
  O: 0,
  IR: 0,
  PUP: 0,
  SUS: 0,
  EXEMPT: 0,
}

const BACKUP_TRANSFER_RATE = 0.85
const BACKUP_CAP_OF_STARTER = 0.92
const ALREADY_ABSORBED_RATIO = 0.72

export function gameStatusAppliesToWeek(week: number): boolean {
  return week === hubCurrentWeek()
}

export function projectionStatusForWeek(playerId: string, week: number): InjuryStatus {
  const status = currentInjuryStatus(playerId)
  if (isSeasonEnding(status)) return status
  if (!gameStatusAppliesToWeek(week)) return 'ACT'
  return status
}

export function statusProjectionFactor(playerId: string, week: number): number {
  return STATUS_PROJECTION_FACTOR[projectionStatusForWeek(playerId, week)] ?? 1
}

function cloneProjection(proj: PlayerProjection): PlayerProjection {
  return {
    ...proj,
    stats: { ...proj.stats },
  }
}

function addStats(left: StatLine, right: StatLine): StatLine {
  const next = emptyStats()
  ;(Object.keys(next) as (keyof StatLine)[]).forEach((key) => {
    next[key] = left[key] + right[key]
  })
  return next
}

function applyFactor(proj: PlayerProjection, factor: number, scoring: ScoringSettings): PlayerProjection {
  if (factor >= 0.999) return proj
  if (factor <= 0) {
    return {
      ...proj,
      stats: emptyStats(),
      points: 0,
      floor: 0,
      median: 0,
      ceiling: 0,
    }
  }
  const stats = scaleStats(proj.stats, factor)
  const points = scorePlayer(proj.player, stats, scoring)
  const scale = proj.points > 0 ? points / proj.points : factor
  return {
    ...proj,
    stats,
    points,
    floor: proj.floor * scale,
    median: proj.median * scale,
    ceiling: proj.ceiling * scale,
  }
}

function healthyPoints(player: Player, week: number, scoring: ScoringSettings, fallback: number): number {
  const sources = weekSourceStatLines(player.id, week)
  const sleeper = sources.sleeper ? scorePlayer(player, sources.sleeper, scoring) : 0
  const espn = sources.espn ? scorePlayer(player, sources.espn, scoring) : 0
  return Math.max(fallback, sleeper, espn)
}

function vacatedShare(status: InjuryStatus): number {
  if (isUnavailable(status) || isSeasonEnding(status)) return 1
  if (status === 'D') return 1 - STATUS_PROJECTION_FACTOR.D
  return 0
}

function teammateGroups(players: Player[]): Map<string, Player[]> {
  const groups = new Map<string, Player[]>()
  for (const player of players) {
    if (player.pos === 'DST' || player.pos === 'K' || player.team === 'FA') continue
    const key = `${player.team}:${player.pos}`
    const list = groups.get(key) ?? []
    list.push(player)
    groups.set(key, list)
  }
  return groups
}

export function applyStatusAndDepthAdjustments(
  raw: Map<string, PlayerProjection>,
  week: number,
  scoring: ScoringSettings,
): Map<string, PlayerProjection> {
  const adjusted = new Map<string, PlayerProjection>()
  for (const [id, proj] of raw) adjusted.set(id, cloneProjection(proj))

  if (gameStatusAppliesToWeek(week)) {
    const groups = teammateGroups([...adjusted.values()].filter((proj) => !proj.played).map((proj) => proj.player))
    for (const group of groups.values()) {
      const ranked = [...group].sort((left, right) => {
        const leftRaw = raw.get(left.id)?.points ?? 0
        const rightRaw = raw.get(right.id)?.points ?? 0
        const depthDelta = depthSortValue(left, leftRaw) - depthSortValue(right, rightRaw)
        if (depthDelta !== 0) return depthDelta
        return rightRaw - leftRaw
      })

      for (let index = 0; index < ranked.length; index += 1) {
        const starter = ranked[index]
        if (!starter) continue
        const starterRaw = raw.get(starter.id)
        if (!starterRaw || starterRaw.bye) continue
        const status = projectionStatusForWeek(starter.id, week)
        const share = vacatedShare(status)
        if (share <= 0) continue
        const starterHealthy = healthyPoints(starter, week, scoring, starterRaw.points)
        if (starterHealthy <= 0) continue

        const backup = ranked.slice(index + 1).find((player) => {
          const backupStatus = projectionStatusForWeek(player.id, week)
          return !isUnavailable(backupStatus) && !isSeasonEnding(backupStatus)
        })
        if (!backup) continue
        const backupProj = adjusted.get(backup.id)
        const backupRaw = raw.get(backup.id)
        if (!backupProj || !backupRaw || backupRaw.bye) continue
        if (backupProj.points >= starterHealthy * ALREADY_ABSORBED_RATIO) continue

        const vacatedPoints = starterHealthy * share
        const room = Math.max(0, starterHealthy * BACKUP_CAP_OF_STARTER - backupProj.points)
        const addPoints = Math.min(vacatedPoints * BACKUP_TRANSFER_RATE, room)
        if (addPoints < 0.15 || starterHealthy <= 0) continue
        const sourceStats = starterRaw.points > 0.5 ? starterRaw.stats : (weekSourceStatLines(starter.id, week).sleeper ?? starterRaw.stats)
        const scale = addPoints / Math.max(starterHealthy, 0.5)
        const boosted = addStats(backupProj.stats, scaleStats(sourceStats, scale))
        const points = scorePlayer(backup, boosted, scoring)
        const bump = backupProj.points > 0 ? points / backupProj.points : 1
        adjusted.set(backup.id, {
          ...backupProj,
          stats: boosted,
          points,
          floor: backupProj.floor * bump,
          median: backupProj.median * bump,
          ceiling: backupProj.ceiling * bump,
        })
      }
    }
  }

  for (const [id, proj] of adjusted) {
    if (proj.played || isTeamGameComplete(proj.player.team, week)) {
      adjusted.set(id, proj)
      continue
    }
    const factor = proj.bye ? 1 : statusProjectionFactor(id, week)
    adjusted.set(id, applyFactor(proj, factor, scoring))
  }
  return adjusted
}

let cacheKey = ''
let cacheValue: Map<string, PlayerProjection> | null = null

export function adjustedProjectionCacheKey(week: number, scoring: ScoringSettings): string {
  return [
    week,
    scoring.preset,
    scoring.rec,
    scoring.tePremium ? 1 : 0,
    liveProjectionRevision(),
    liveActualsRevision(),
    liveScheduleRevisionId(),
    depthChartRevision(),
    playerCatalogRevision(),
    injuryRevision(),
    hubCurrentWeek(),
    PLAYERS.length,
  ].join('|')
}

export function readAdjustedCache(key: string): Map<string, PlayerProjection> | null {
  return cacheKey === key ? cacheValue : null
}

export function writeAdjustedCache(key: string, value: Map<string, PlayerProjection>): void {
  cacheKey = key
  cacheValue = value
}

export function clearAdjustedProjectionCache(): void {
  cacheKey = ''
  cacheValue = null
}

