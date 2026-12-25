import { monetization } from '../config/monetization'
import { submitGoogleForm } from './googleForm'
import type { ScoringSettings } from './types'

export const WAITLIST_SCORING_FORMATS = ['PPR', 'Half', 'Std', 'TE+'] as const
export type WaitlistScoringFormat = (typeof WAITLIST_SCORING_FORMATS)[number]

export type WaitlistDelivery = 'google-form' | 'local-preview'

export interface ProWaitlistSignup {
  email: string
  scoring: WaitlistScoringFormat
  sleeperUsername: string
  savedAt: number
  delivery: WaitlistDelivery
}

export interface ProWaitlistInput {
  email: string
  scoring: string
  sleeperUsername?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SLEEPER_USERNAME_MAX = 40

export function isWaitlistScoringFormat(value: string): value is WaitlistScoringFormat {
  return (WAITLIST_SCORING_FORMATS as readonly string[]).includes(value)
}

export function isValidWaitlistEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim())
}

export function normalizeSleeperUsername(value: string): string {
  return value.trim().replace(/^@+/, '')
}

export function isValidSleeperUsername(value: string): boolean {
  const username = normalizeSleeperUsername(value)
  if (!username) return true
  if (username.length > SLEEPER_USERNAME_MAX) return false
  return /^[A-Za-z0-9._-]+$/.test(username)
}

export function scoringFormatFromSettings(scoring: ScoringSettings): WaitlistScoringFormat {
  if (scoring.tePremium) return 'TE+'
  if (scoring.preset === 'half') return 'Half'
  if (scoring.preset === 'standard') return 'Std'
  return 'PPR'
}

export function validateWaitlistInput(input: ProWaitlistInput): string | null {
  if (!isValidWaitlistEmail(input.email)) return 'Enter a valid email.'
  if (!isWaitlistScoringFormat(input.scoring)) return 'Pick a scoring format.'
  if (!isValidSleeperUsername(input.sleeperUsername ?? '')) {
    return 'Sleeper username can use letters, numbers, dots, dashes, or underscores.'
  }
  return null
}

export function waitlistFormConfigured(): boolean {
  return monetization.googleForm.formResponseUrl.trim().length > 0
}

export function loadProWaitlist(): ProWaitlistSignup | null {
  try {
    const raw = localStorage.getItem(monetization.pro.waitlistStorageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ProWaitlistSignup>
    if (!parsed.email || !parsed.scoring || !isWaitlistScoringFormat(parsed.scoring)) return null
    return {
      email: parsed.email,
      scoring: parsed.scoring,
      sleeperUsername: parsed.sleeperUsername ?? '',
      savedAt: parsed.savedAt ?? 0,
      delivery: parsed.delivery === 'google-form' ? 'google-form' : 'local-preview',
    }
  } catch {
    return null
  }
}

export function saveProWaitlist(signup: Omit<ProWaitlistSignup, 'savedAt'>): ProWaitlistSignup {
  const next = { ...signup, savedAt: Date.now() }
  localStorage.setItem(monetization.pro.waitlistStorageKey, JSON.stringify(next))
  return next
}

export function loadSavedSleeperUsername(): string {
  try {
    return normalizeSleeperUsername(localStorage.getItem(monetization.pro.sleeperUsernameStorageKey) ?? '')
  } catch {
    return ''
  }
}

export function saveSleeperUsername(username: string): void {
  const next = normalizeSleeperUsername(username)
  if (!next || !isValidSleeperUsername(next)) return
  localStorage.setItem(monetization.pro.sleeperUsernameStorageKey, next)
}

export function waitlistConfirmationCopy(delivery: WaitlistDelivery): { title: string; body: string } {
  if (delivery === 'google-form') {
    return {
      title: 'Waitlist interest saved',
      body: 'Submitted through this site’s existing form and saved on this device. This page does not send a confirmation email.',
    }
  }
  return {
    title: 'Saved on this device',
    body: 'Preview mode: stored locally on this device. No waitlist server accepted it, so nothing was emailed or posted off-device.',
  }
}

function waitlistMessage(signup: Pick<ProWaitlistSignup, 'scoring' | 'sleeperUsername'>): string {
  const sleeper = signup.sleeperUsername ? `Sleeper: ${signup.sleeperUsername}` : 'Sleeper: not provided'
  return `Weekly Custom Roster Brief waitlist. Scoring: ${signup.scoring}. ${sleeper}.`
}

export async function submitProWaitlist(input: ProWaitlistInput): Promise<ProWaitlistSignup> {
  const error = validateWaitlistInput(input)
  if (error) throw new Error(error)

  const email = input.email.trim()
  const scoring = input.scoring as WaitlistScoringFormat
  const sleeperUsername = normalizeSleeperUsername(input.sleeperUsername ?? '')
  const existing = loadProWaitlist()
  const sameSignup =
    existing?.email.toLowerCase() === email.toLowerCase() &&
    existing.scoring === scoring &&
    existing.sleeperUsername === sleeperUsername

  if (sleeperUsername) saveSleeperUsername(sleeperUsername)

  if (sameSignup && existing.delivery === 'google-form') {
    return existing
  }

  let delivery: WaitlistDelivery = 'local-preview'
  if (waitlistFormConfigured()) {
    try {
      const posted = await submitGoogleForm({
        email,
        type: monetization.googleForm.types.proWaitlist,
        interest: scoring,
        message: waitlistMessage({ scoring, sleeperUsername }),
      })
      if (posted) delivery = 'google-form'
    } catch {
      delivery = 'local-preview'
    }
  }

  return saveProWaitlist({ email, scoring, sleeperUsername, delivery })
}
