import { isLiveOffer, monetization } from '../config/monetization'

const DAY_MS = 24 * 60 * 60 * 1000

interface SupportPopupRecord {
  dismissedAt: number
}

function previewValue(): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get(monetization.supportPopup.previewParam)
}

export function isSupportPopupPreview(): boolean {
  return previewValue() === '1'
}

export function isSupportPopupReset(): boolean {
  return previewValue() === 'reset'
}

export function supportPopupIsLive(): boolean {
  return isLiveOffer(monetization.supportPopup)
}

function readRecord(): SupportPopupRecord | null {
  try {
    const raw = localStorage.getItem(monetization.supportPopup.storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SupportPopupRecord>
    if (typeof parsed.dismissedAt !== 'number' || !Number.isFinite(parsed.dismissedAt)) return null
    return { dismissedAt: parsed.dismissedAt }
  } catch {
    return null
  }
}

export function resetSupportPopupDismissal(): void {
  try {
    localStorage.removeItem(monetization.supportPopup.storageKey)
  } catch {
    // Ignore storage failures; the popup can still show for this visit.
  }
}

export function rememberSupportPopupDismissal(now = Date.now()): void {
  try {
    const record: SupportPopupRecord = { dismissedAt: now }
    localStorage.setItem(monetization.supportPopup.storageKey, JSON.stringify(record))
  } catch {
    // Ignore storage failures; dismissal still closes the modal for this visit.
  }
}

export function supportPopupCooldownActive(now = Date.now()): boolean {
  const record = readRecord()
  if (!record) return false
  const cooldownMs = Math.max(0, monetization.supportPopup.cooldownDays) * DAY_MS
  return now - record.dismissedAt < cooldownMs
}

export function shouldOfferSupportPopup(now = Date.now()): boolean {
  if (!supportPopupIsLive()) return false
  if (isSupportPopupPreview()) return true
  return !supportPopupCooldownActive(now)
}
