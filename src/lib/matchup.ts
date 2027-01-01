import type { MatchupGrade, PlayerProjection } from './types'

export const MATCHUP_RANK_LEGEND =
  'Defense rank #1 is the toughest matchup and #32 is the easiest. Tough = ranks 1–10, Neutral = 11–22, Easy = 23–32.'

export function matchupLabel(proj: PlayerProjection): string {
  if (proj.bye) return 'BYE'
  const side = proj.home ? 'vs' : '@'
  const pos = proj.player.pos === 'DST' ? 'D/ST' : proj.player.pos
  const when = proj.gameLabel ? ` · ${proj.gameLabel}` : ''
  return `${side} ${proj.opponent}${when} · #${proj.oppRank} vs ${pos}`
}

export function matchupBadgeClass(proj: PlayerProjection): string {
  if (proj.bye || !proj.grade) return 'tough'
  return proj.grade.toLowerCase()
}

export function matchupSummary(proj: PlayerProjection): {
  bye: boolean
  opponent: string | null
  home: boolean
  oppRank: number | null
  grade: MatchupGrade | null
  label: string
  badgeClass: string
} {
  return {
    bye: proj.bye,
    opponent: proj.opponent,
    home: proj.home,
    oppRank: proj.oppRank,
    grade: proj.grade,
    label: matchupLabel(proj),
    badgeClass: matchupBadgeClass(proj),
  }
}
