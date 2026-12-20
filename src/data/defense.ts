import type { DefenseRanks } from '../lib/types'

/**
 * 2026 defense-vs-position ranks through mid-December.
 * Rank 1 = stingiest (toughest fantasy matchup), 32 = most generous.
 * QB/RB/WR/TE from season fantasy points allowed. K/DST derived from
 * opponent scoring environment and offensive efficiency.
 */
export const DEFENSE_RANKS: Record<string, DefenseRanks> = {
  ARI: { QB: 26, RB: 23, WR: 15, TE: 27, K: 22, DST: 24 },
  ATL: { QB: 20, RB: 32, WR: 19, TE: 18, K: 25, DST: 21 },
  BAL: { QB: 24, RB: 11, WR: 27, TE: 24, K: 18, DST: 14 },
  BUF: { QB: 10, RB: 18, WR: 17, TE: 16, K: 12, DST: 8 },
  CAR: { QB: 23, RB: 31, WR: 28, TE: 15, K: 28, DST: 27 },
  CHI: { QB: 21, RB: 20, WR: 16, TE: 7, K: 16, DST: 18 },
  CIN: { QB: 19, RB: 9, WR: 9, TE: 25, K: 14, DST: 11 },
  CLE: { QB: 5, RB: 10, WR: 10, TE: 20, K: 9, DST: 16 },
  DAL: { QB: 28, RB: 29, WR: 30, TE: 11, K: 27, DST: 12 },
  DEN: { QB: 11, RB: 17, WR: 5, TE: 29, K: 8, DST: 7 },
  DET: { QB: 31, RB: 14, WR: 22, TE: 32, K: 30, DST: 6 },
  GB: { QB: 8, RB: 28, WR: 23, TE: 2, K: 15, DST: 15 },
  HOU: { QB: 14, RB: 15, WR: 13, TE: 9, K: 11, DST: 10 },
  IND: { QB: 16, RB: 21, WR: 12, TE: 17, K: 17, DST: 19 },
  JAX: { QB: 9, RB: 1, WR: 24, TE: 1, K: 13, DST: 9 },
  KC: { QB: 3, RB: 7, WR: 1, TE: 23, K: 4, DST: 5 },
  LAC: { QB: 17, RB: 27, WR: 18, TE: 13, K: 21, DST: 28 },
  LAR: { QB: 7, RB: 6, WR: 3, TE: 4, K: 6, DST: 4 },
  LV: { QB: 29, RB: 25, WR: 26, TE: 30, K: 26, DST: 26 },
  MIA: { QB: 13, RB: 26, WR: 7, TE: 21, K: 19, DST: 25 },
  MIN: { QB: 1, RB: 5, WR: 4, TE: 5, K: 3, DST: 13 },
  NE: { QB: 15, RB: 19, WR: 29, TE: 6, K: 20, DST: 17 },
  NO: { QB: 22, RB: 30, WR: 11, TE: 28, K: 24, DST: 23 },
  NYG: { QB: 30, RB: 12, WR: 20, TE: 14, K: 23, DST: 22 },
  NYJ: { QB: 18, RB: 24, WR: 6, TE: 19, K: 10, DST: 20 },
  PHI: { QB: 27, RB: 22, WR: 31, TE: 3, K: 29, DST: 30 },
  PIT: { QB: 4, RB: 13, WR: 8, TE: 8, K: 7, DST: 18 },
  SEA: { QB: 2, RB: 2, WR: 2, TE: 10, K: 2, DST: 3 },
  SF: { QB: 12, RB: 3, WR: 21, TE: 22, K: 5, DST: 2 },
  TB: { QB: 6, RB: 4, WR: 14, TE: 26, K: 8, DST: 16 },
  TEN: { QB: 32, RB: 16, WR: 32, TE: 12, K: 32, DST: 32 },
  WAS: { QB: 25, RB: 8, WR: 25, TE: 31, K: 18, DST: 15 },
}

export function ranksFor(team: string): DefenseRanks {
  return (
    DEFENSE_RANKS[team] ?? {
      QB: 16,
      RB: 16,
      WR: 16,
      TE: 16,
      K: 16,
      DST: 16,
    }
  )
}
