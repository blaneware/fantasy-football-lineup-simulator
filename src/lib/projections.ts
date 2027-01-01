import { ranksFor } from '../data/defense'
import { matchupFor } from '../data/schedule'
import { PLAYERS, playerById } from '../data/players'
import { applyModeledDstStats } from './dstModel'
import { isPlayerReleased } from './playerCatalog'
import { weekActualStatLine } from './liveActuals'
import { weekStatLine } from './liveProjections'
import { formatKickoffCst, gameForTeam, gameResultLabel, isTeamGameComplete } from './nflSchedule'
import { emptyStats, scaleStats, scorePlayer } from './scoring'
import {
  adjustedProjectionCacheKey,
  applyStatusAndDepthAdjustments,
  readAdjustedCache,
  writeAdjustedCache,
} from './statusAdjust'
import type {
  LineupMap,
  MatchupGrade,
  Player,
  PlayerProjection,
  Position,
  ScoringSettings,
  SlotCounts,
  TeamSummary,
} from './types'
import { lineupPlayerIds, slotEligible, slotInstances } from './lineup'

const Z15 = -1.036433
const Z85 = 1.036433

export function matchupFactor(rank: number): number {
  return 0.84 + ((rank - 1) / 31) * 0.32
}

export function matchupGrade(rank: number): MatchupGrade {
  if (rank >= 23) return 'Easy'
  if (rank <= 10) return 'Tough'
  return 'Neutral'
}

function percentile(points: number, sigma: number, z: number): number {
  if (points <= 0) return 0
  return Math.max(0, points * Math.exp(z * sigma - 0.5 * sigma * sigma))
}

function rawProjectPlayer(player: Player, week: number, scoring: ScoringSettings): PlayerProjection {
  const slate = matchupFor(player.team, week)
  if (slate.bye || !slate.opponent) {
    return {
      player,
      week,
      bye: true,
      opponent: null,
      home: false,
      oppRank: null,
      grade: null,
      factor: 0,
      stats: emptyStats(),
      points: 0,
      floor: 0,
      median: 0,
      ceiling: 0,
      sigmaSafe: player.sigma,
    }
  }

  const ranks = ranksFor(slate.opponent)
  const oppRank = ranks[player.pos]
  const game = gameForTeam(player.team, week)
  const played = isTeamGameComplete(player.team, week)
  const actual = played ? weekActualStatLine(player.id, week) : null
  const live = actual ?? weekStatLine(player.id, week)
  const released = isPlayerReleased(player.id) || player.team === 'FA'
  const factor = live ? 1 : matchupFactor(oppRank)
  const stats = live ? { ...live } : scaleStats(player.stats, factor)
  const kickoff = game?.kickoff
  const gameLabel = played
    ? gameResultLabel(game, player.team) ?? 'Played'
    : formatKickoffCst(kickoff) ?? undefined
  if (player.pos === 'DST') {
    if (!live) stats.ptsAllowed = player.stats.ptsAllowed / Math.max(0.75, factor)
    applyModeledDstStats(stats)
    stats.dstPts = scorePlayer(player, stats, scoring)
  }
  const rawPoints = played && !actual ? 0 : scorePlayer(player, stats, scoring)
  if (released) {
    return {
      player,
      week,
      bye: false,
      opponent: slate.opponent,
      home: slate.home,
      oppRank,
      grade: matchupGrade(oppRank),
      factor,
      stats,
      points: 0,
      floor: 0,
      median: 0,
      ceiling: 0,
      sigmaSafe: player.sigma,
      played,
      actual: Boolean(actual),
      kickoff,
      gameLabel,
    }
  }
  if (played) {
    return {
      player,
      week,
      bye: false,
      opponent: slate.opponent,
      home: slate.home,
      oppRank,
      grade: matchupGrade(oppRank),
      factor: 1,
      stats: actual ? stats : emptyStats(),
      points: rawPoints,
      floor: rawPoints,
      median: rawPoints,
      ceiling: rawPoints,
      sigmaSafe: player.sigma,
      played: true,
      actual: Boolean(actual),
      kickoff,
      gameLabel,
    }
  }
  const median = percentile(rawPoints, player.sigma, 0)
  return {
    player,
    week,
    bye: false,
    opponent: slate.opponent,
    home: slate.home,
    oppRank,
    grade: matchupGrade(oppRank),
    factor,
    stats,
    points: rawPoints,
    floor: percentile(rawPoints, player.sigma, Z15),
    median,
    ceiling: percentile(rawPoints, player.sigma, Z85),
    sigmaSafe: player.sigma,
    kickoff,
    gameLabel,
  }
}

function adjustedPool(week: number, scoring: ScoringSettings): Map<string, PlayerProjection> {
  const key = adjustedProjectionCacheKey(week, scoring)
  const cached = readAdjustedCache(key)
  if (cached) return cached
  const raw = new Map(PLAYERS.map((player) => [player.id, rawProjectPlayer(player, week, scoring)]))
  const adjusted = applyStatusAndDepthAdjustments(raw, week, scoring)
  writeAdjustedCache(key, adjusted)
  return adjusted
}

export function projectPlayer(player: Player, week: number, scoring: ScoringSettings): PlayerProjection {
  return adjustedPool(week, scoring).get(player.id) ?? rawProjectPlayer(player, week, scoring)
}

export function projectPool(week: number, scoring: ScoringSettings): Map<string, PlayerProjection> {
  return new Map(adjustedPool(week, scoring))
}

export function summarizeLineup(
  lineup: LineupMap,
  slots: SlotCounts,
  projections: Map<string, PlayerProjection>,
): TeamSummary {
  const byPos: Record<Position, number> = { QB: 0, RB: 0, WR: 0, TE: 0, K: 0, DST: 0 }
  let projected = 0
  let filled = 0
  let byes = 0
  const ids = lineupPlayerIds(lineup, slots)
  for (const id of ids) {
    const proj = projections.get(id)
    if (!proj) continue
    filled += 1
    projected += proj.points
    byPos[proj.player.pos] += proj.points
    if (proj.bye) byes += 1
  }

  const samples = simulateTeamScores(ids, projections, 2500, 17)
  samples.sort((a, b) => a - b)
  const floor = samples[Math.floor(samples.length * 0.15)] ?? 0
  const median = samples[Math.floor(samples.length * 0.5)] ?? 0
  const ceiling = samples[Math.floor(samples.length * 0.85)] ?? 0

  return {
    projected,
    floor,
    median,
    ceiling,
    byPos,
    filled,
    byes,
    slots: slotInstances(slots).length,
  }
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function gaussian(rng: () => number): number {
  const u = Math.max(1e-9, rng())
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

export function samplePlayerPoints(proj: PlayerProjection, rng: () => number): number {
  if (proj.bye || proj.points <= 0) return 0
  const z = gaussian(rng)
  const sigma = proj.player.sigma
  return Math.max(0, proj.points * Math.exp(sigma * z - 0.5 * sigma * sigma))
}

export function simulateTeamScores(
  ids: string[],
  projections: Map<string, PlayerProjection>,
  trials: number,
  seed: number,
): number[] {
  const rng = mulberry32(seed)
  const prepared = ids
    .map((id) => projections.get(id))
    .filter((proj): proj is PlayerProjection => Boolean(proj))
  const scores = new Array<number>(trials)
  for (let i = 0; i < trials; i += 1) {
    let total = 0
    for (const proj of prepared) total += samplePlayerPoints(proj, rng)
    scores[i] = total
  }
  return scores
}

export function autoFillLineup(
  slots: SlotCounts,
  projections: Map<string, PlayerProjection>,
  exclude: Set<string> = new Set(),
  unavailable: Set<string> = new Set(),
): LineupMap {
  const lineup: LineupMap = Object.fromEntries(slotInstances(slots).map((slot) => [slot.id, null]))
  const used = new Set(exclude)
  const ranked = [...projections.values()].sort((a, b) => {
    if (a.bye !== b.bye) return a.bye ? 1 : -1
    return b.points - a.points
  })

  for (const slot of slotInstances(slots)) {
    const pick = ranked.find((proj) => (
      !used.has(proj.player.id)
      && !unavailable.has(proj.player.id)
      && slotEligible(slot.type, proj.player.pos)
    ))
    if (pick) {
      lineup[slot.id] = pick.player.id
      used.add(pick.player.id)
    }
  }
  return lineup
}

export function getPlayer(id: string | null): Player | undefined {
  return id ? playerById(id) : undefined
}
