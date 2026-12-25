import { PUBLIC_APP_URL, SHARE_HASHTAGS } from './shareCard'
import type { CompareVerdict } from './playerCompare'

export interface CompareSharePlayer {
  name: string
  pos: string
  team: string
  matchup: string
  avg: number
  floor: number
  ceiling: number
  firstPlaceRate: number
  rank: number
}

export interface CompareShareInput {
  week: number
  scoring: string
  verdict: CompareVerdict | null
  players: CompareSharePlayer[]
  matchupUrl?: string
}

export function twitterWeightedLength(text: string): number {
  return text.replace(/https?:\/\/\S+/g, 'x'.repeat(23)).length
}

export function compareShareUrl(search = ''): string {
  const suffix = search && !search.startsWith('?') ? `?${search}` : search
  return `${PUBLIC_APP_URL}/${suffix}`
}

export function compareShareText(input: CompareShareInput): string {
  const leader = input.players[0]
  const verdict = input.verdict?.subtitle ?? 'Close call — either way, trust your gut.'
  const url = input.matchupUrl ?? compareShareUrl()
  const headline = leader
    ? `Who should I start? Week ${input.week} ${input.scoring}: ${verdict} (${(leader.firstPlaceRate * 100).toFixed(1)}% #1 finishes). Trust your gut.`
    : `Who should I start? Week ${input.week} ${input.scoring} start or sit. Trust your gut.`
  const ranked = input.players
    .map((player) => `${player.rank}. ${player.name} ${player.avg.toFixed(1)}`)
    .join(' · ')
  const withRanked = [headline, ranked, url, SHARE_HASHTAGS].filter(Boolean).join('\n')
  if (twitterWeightedLength(withRanked) <= 280) return withRanked
  const withTags = [headline, url, SHARE_HASHTAGS].join('\n')
  if (twitterWeightedLength(withTags) <= 280) return withTags
  return [headline, url].join('\n')
}
