import { isLiveOffer, monetization } from '../config/monetization'

export function tnfBannerIsLive(now = Date.now()): boolean {
  if (!isLiveOffer(monetization.tnfBanner)) return false
  const expiresAt = Date.parse(monetization.tnfBanner.expiresAt)
  if (Number.isFinite(expiresAt) && now >= expiresAt) return false
  return true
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

export function shouldShowTnfBanner(now = Date.now()): boolean {
  return tnfBannerIsLive(now) && !tnfBannerDismissed()
}
