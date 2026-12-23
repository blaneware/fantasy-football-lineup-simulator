import { isLiveOffer, monetization } from '../config/monetization'

const GAME_DAY_START = Date.parse('2026-12-24T05:00:00.000Z')

export function tnfBannerIsLive(now = Date.now()): boolean {
  if (!isLiveOffer(monetization.tnfBanner)) return false
  const hideAfter = Date.parse(monetization.tnfBanner.hideAfter)
  if (Number.isFinite(hideAfter) && now >= hideAfter) return false
  return true
}

export function tnfBannerCopy(now = Date.now()): string {
  return now >= GAME_DAY_START ? monetization.tnfBanner.textGameDay : monetization.tnfBanner.text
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
