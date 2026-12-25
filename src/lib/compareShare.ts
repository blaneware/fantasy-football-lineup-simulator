import { PUBLIC_APP_URL } from './shareCard'
import type { CompareVerdict } from './playerCompare'

export const COMPARE_SHARE_HASHTAGS = '#FantasyFootball #StartSit #FFLineupSimulator'
export const COMPARE_SHARE_SIGNOFF = 'Trust your gut and good luck 🤘'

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
  scoringPreset?: string
  tePremium?: boolean
  verdict: CompareVerdict | null
  players: CompareSharePlayer[]
  matchupUrl?: string
}

export function twitterWeightedLength(text: string): number {
  const urls = text.match(/https?:\/\/\S+/g) ?? []
  const withoutUrls = text.replace(/https?:\/\/\S+/g, '')
  let length = urls.length * 23
  for (const char of withoutUrls) {
    length += /\p{Extended_Pictographic}/u.test(char) ? 2 : 1
  }
  return length
}

export function compareShareUrl(
  week: number,
  scoringPreset = 'ppr',
  tePremium = false,
): string {
  const params = new URLSearchParams()
  params.set('w', String(week))
  params.set('sc', scoringPreset)
  if (tePremium) params.set('te', '1')
  return `${PUBLIC_APP_URL}/?${params.toString()}`
}

export function smsShareUrl(text: string): string {
  return `sms:?&body=${encodeURIComponent(text)}`
}

export function facebookShareUrl(url: string, text: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`
}

export function emailShareUrl(title: string, text: string): string {
  return `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`
}

export function compareShareText(input: CompareShareInput): string {
  const leader = input.players[0]
  const verdict = input.verdict?.subtitle ?? 'Close call — tough one to call.'
  const url = input.matchupUrl ?? compareShareUrl(input.week, input.scoringPreset ?? 'ppr', input.tePremium)
  const headline = leader
    ? `Who should I start? Week ${input.week} ${input.scoring}: ${verdict} ${leader.name} wins ${(leader.firstPlaceRate * 100).toFixed(1)}% of sims.`
    : `Who should I start? Week ${input.week} ${input.scoring} start or sit.`
  const ranked = input.players
    .map((player) => `${player.rank}. ${player.name} ${player.avg.toFixed(1)}`)
    .join(' · ')
  const withRanked = [headline, ranked, COMPARE_SHARE_SIGNOFF, url, COMPARE_SHARE_HASHTAGS].filter(Boolean).join('\n')
  if (twitterWeightedLength(withRanked) <= 280) return withRanked
  const withTags = [headline, COMPARE_SHARE_SIGNOFF, url, COMPARE_SHARE_HASHTAGS].join('\n')
  if (twitterWeightedLength(withTags) <= 280) return withTags
  return [headline, COMPARE_SHARE_SIGNOFF, url].join('\n')
}
