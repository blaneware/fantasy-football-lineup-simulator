import { monetization, type SponsorInquiry } from '../config/monetization'
import { submitGoogleForm } from './googleForm'

export function loadSponsorInquiry(): SponsorInquiry | null {
  try {
    const raw = localStorage.getItem(monetization.sponsorStorageKey)
    if (!raw) return null
    return JSON.parse(raw) as SponsorInquiry
  } catch {
    return null
  }
}

export function saveSponsorInquiry(inquiry: Omit<SponsorInquiry, 'savedAt'>): SponsorInquiry {
  const next = { ...inquiry, savedAt: Date.now() }
  localStorage.setItem(monetization.sponsorStorageKey, JSON.stringify(next))
  return next
}

export async function submitSponsorInquiry(inquiry: Omit<SponsorInquiry, 'savedAt'>): Promise<void> {
  saveSponsorInquiry(inquiry)

  const posted = await submitGoogleForm({
    email: inquiry.email,
    type: monetization.googleForm.types.sponsorInquiry,
    name: inquiry.name,
    company: inquiry.company,
    interest: inquiry.interest,
    message: inquiry.message,
  })
  if (posted) return

  const endpoint = monetization.sponsorEndpoint || monetization.sponsorContactUrl
  if (!endpoint) return
  await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...inquiry,
      source: 'lineup-simulator-sponsor',
    }),
  })
}
