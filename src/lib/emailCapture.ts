import { monetization } from '../config/monetization'
import { submitGoogleForm } from './googleForm'

export interface EmailSignup {
  email: string
  savedAt: number
}

export function loadEmailSignup(): EmailSignup | null {
  try {
    const raw = localStorage.getItem(monetization.emailStorageKey)
    if (!raw) return null
    return JSON.parse(raw) as EmailSignup
  } catch {
    return null
  }
}

export function saveEmailSignup(email: string): EmailSignup {
  const next = { email, savedAt: Date.now() }
  localStorage.setItem(monetization.emailStorageKey, JSON.stringify(next))
  return next
}

export async function submitEmailSignup(email: string): Promise<void> {
  const existing = loadEmailSignup()
  saveEmailSignup(email)
  if (existing?.email.toLowerCase() === email.toLowerCase()) return

  const posted = await submitGoogleForm({
    email,
    type: monetization.googleForm.types.emailSignup,
  })
  if (posted) return

  if (!monetization.emailEndpoint) return
  await fetch(monetization.emailEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, source: 'lineup-simulator' }),
  })
}
