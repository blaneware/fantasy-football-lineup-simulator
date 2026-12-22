/**
 * Owner monetization hooks for Fantasy Football Lineup Simulator.
 *
 * The core simulator stays 100% free. Drop real URLs into the placeholders
 * below — no other files need to change.
 *
 * Email capture & sponsor inquiries (Google Forms):
 *   Both forms POST to `googleForm.formResponseUrl`, which appends a row to
 *   the linked Google Sheet. Field entry IDs live in `googleForm.fields`.
 *   Leave `formResponseUrl` empty to keep signups on-device only.
 *   Optional webhook fallbacks (`emailEndpoint`, `sponsorEndpoint`) are used
 *   only when the Google Form URL is empty.
 *
 * Partner slot:
 *   `partner.mode = "invite"` shows the open sponsorship invite.
 *   `partner.mode = "live"` swaps in a signed partner banner using `partner.live`.
 *   Set `partner.enabled` to false to hide the slot.
 *
 * Sponsor inquiries:
 *   `sponsorEmail` is owner-only wiring and is never rendered on the page.
 *
 * Tip jar & paid playoff breakdown:
 *   `tipJar.url` and `playoffBreakdown.url` currently point at
 *   https://buymeacoffee.com/blaneware. Buttons and cards render only when
 *   that URL is non-empty, so the live site never shows a dead link.
 *
 * Support popup:
 *   `supportPopup` shows a dismissible visit modal after `delayMs`.
 *   Dismissal or a CTA click is stored in localStorage for `cooldownDays`.
 *   Preview with `?support_popup=1`. Reset stored dismissal with
 *   `?support_popup=reset`. Set `enabled` to false to hide the popup.
 *
 * Go Pro:
 *   Set `pro.checkoutUrl` to a Stripe Payment Link.
 *   If checkout is empty, the Pro modal uses `pro.waitlistUrl` or the email bar.
 */
export const monetization = {
  emailEndpoint: '',
  emailStorageKey: 'ffls-start-sit-email-v1',
  sponsorEndpoint: '',
  sponsorContactUrl: '',
  sponsorEmail: '',
  sponsorStorageKey: 'ffls-sponsor-inquiry-v1',
  googleForm: {
    formResponseUrl:
      'https://docs.google.com/forms/d/e/1FAIpQLSf9Fp7S28DAYXoNGaFnrXVJ5eSNrgMRa1LrC7zkHeN-ZJtCCw/formResponse',
    source: 'fflineupsimulator.blaneware.com',
    types: {
      emailSignup: 'email_signup',
      sponsorInquiry: 'sponsor_inquiry',
    },
    fields: {
      email: 'entry.1260361346',
      type: 'entry.578001149',
      source: 'entry.1673511937',
      name: 'entry.1486055832',
      company: 'entry.1492875663',
      interest: 'entry.1691844870',
      message: 'entry.1385052522',
    },
  },
  tipJar: {
    enabled: true,
    url: 'https://buymeacoffee.com/blaneware',
    label: 'Support this free tool — Buy Me a Coffee',
    subtext: 'Tips keep the weekly simulator free and fast.',
  },
  playoffBreakdown: {
    enabled: true,
    url: 'https://buymeacoffee.com/blaneware',
    priceLabel: '$7',
    title: 'Custom Playoff Start/Sit Breakdown',
    description: '10,000-sim deep dive on your Week 16/17 matchup. The weekly simulator stays free.',
    cta: 'Get the $7 breakdown',
  },
  supportPopup: {
    enabled: true,
    url: 'https://buymeacoffee.com/blaneware',
    delayMs: 1200,
    cooldownDays: 7,
    storageKey: 'ffls-support-popup-v1',
    previewParam: 'support_popup',
    eyebrow: 'Optional support',
    title: 'Help keep this simulator free',
    body: 'The Fantasy Football Lineup Simulator stays 100% free. If it helped you set a lineup, a tip takes a few seconds — no signup required.',
    paymentLabel: 'Pay with',
    paymentMethods: ['Apple Pay', 'Google Pay', 'Cash App Pay', 'Link', 'Credit / Debit Card'],
    paymentNote: 'Link is 1-click checkout. Every option uses the same Buy Me a Coffee page.',
    cta: 'Leave a tip — no signup required',
    dismiss: 'No thanks, continue to simulator',
  },
  partner: {
    enabled: true,
    mode: 'invite' as 'invite' | 'live',
    invite: {
      badge: 'PARTNERSHIP OPPORTUNITY',
      headline: 'Become Our Official Sportsbook or DFS Partner',
      pitch:
        'Put your brand where engaged fantasy football managers make weekly start/sit, lineup, and roster-import decisions all season long.',
      cta: 'Partner With Us',
      benefits: [
        'Above-the-fold partner card on the weekly simulator',
        'Share Result Card co-branding option for X and group-chat screenshots',
        'Weekly start/sit email sponsorship',
      ],
    },
    live: {
      eyebrow: 'Sponsored',
      title: 'Official Partner',
      body: 'A signed sportsbook, DFS, or fantasy brand offer can live here.',
      cta: 'View partner offer',
      href: '',
    },
  },
  pro: {
    priceLabel: '$29/season',
    checkoutUrl: '',
    waitlistUrl: '',
    features: [
      'Unlimited Sleeper multi-league sync',
      'Playoff path simulator',
      'Waiver wire optimizer',
      'Ad-free mode',
    ],
  },
} as const

export type MonetizationConfig = typeof monetization
export type PartnershipInterest = 'Sportsbook' | 'DFS' | 'Fantasy Tool' | 'Brand Sponsor'
export type GoogleFormSubmissionType =
  (typeof monetization.googleForm.types)[keyof typeof monetization.googleForm.types]

export interface SponsorInquiry {
  name: string
  company: string
  email: string
  interest: PartnershipInterest
  message: string
  savedAt: number
}

export interface GoogleFormPayload {
  email: string
  type: GoogleFormSubmissionType
  name?: string
  company?: string
  interest?: string
  message?: string
}

export function isLiveOffer(offer: { enabled: boolean; url: string }): boolean {
  return offer.enabled && offer.url.trim().length > 0
}
