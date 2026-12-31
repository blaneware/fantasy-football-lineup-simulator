import { isLiveOffer, monetization } from '../config/monetization'
import { teamLabel } from '../data/teams'
import { chicagoWeekday, upcomingThursdayGame } from './nflSchedule'

export function tnfBannerIsLive(week: number, now = Date.now()): boolean {
  if (!isLiveOffer(monetization.tnfBanner)) return false
  return Boolean(upcomingThursdayGame(week, now))
}

export function tnfBannerCopy(week: number, now = Date.now()): string {
  const game = upcomingThursdayGame(week, now)
  if (!game) return ''
  const away = teamLabel(game.away)
  const home = teamLabel(game.home)
  const kickoff = game.kickoff ? Date.parse(game.kickoff) : NaN
  const tonight = Number.isFinite(kickoff) && chicagoWeekday(now) === 'Thu' && chicagoWeekday(kickoff) === 'Thu'
  if (tonight) {
    return `TNF ${away} vs ${home} is tonight — get a $7 same-day start/sit breakdown before lock`
  }
  return `TNF ${away} vs ${home} is Thursday — get a $7 same-day start/sit breakdown before lock`
}

export function tnfBannerDismissed(): boolean {
  try {
    return localStorage.getItem(monetization.tnfBanner.storageKey) === '1'
  } catch {
    return false
  }
}

export function rememberTnfBannerDismissal(): void {
  try {
    localStorage.setItem(monetization.tnfBanner.storageKey, '1')
  } catch {
    // Ignore storage failures; dismissal still hides the banner for this visit.
  }
}
