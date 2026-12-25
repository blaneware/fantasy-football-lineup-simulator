import type { StatLine } from './types'

/**
 * Simulator-modeled D/ST extras.
 * The player pool stores real baseline sacks, INT, FR, TD, and PA only.
 * FF, safeties, and yards allowed are derived from those baselines after
 * matchup scaling. They are not imported from FantasyPros or another feed.
 *
 * forcedFumbles ≈ 0.28 * sacks + 0.85 * FR
 * safeties ≈ 0.04 + 0.025 * sacks − 0.001 * PA
 * yardsAllowed ≈ 180 + 8.4 * PA
 */
export function applyModeledDstStats(stats: StatLine): StatLine {
  stats.forcedFumbles = Math.max(0, stats.sacks * 0.28 + stats.dstFR * 0.85)
  stats.safeties = Math.max(0, 0.04 + stats.sacks * 0.025 - stats.ptsAllowed * 0.001)
  stats.yardsAllowed = Math.max(0, 180 + stats.ptsAllowed * 8.4)
  return stats
}
