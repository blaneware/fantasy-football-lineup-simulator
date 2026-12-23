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
 *   `playoffBreakdown.url` points at the $7 Custom Playoff Lineup Breakdown
 *   Shop item. `tipJar.url` stays on the generic Buy Me a Coffee tip page.
 *   Buttons and cards render only when that URL is non-empty, so the live
 *   site never shows a dead link.
 *
 * TNF banner:
 *   `tnfBanner` is a slim dismissible top strip for the Week 16 Thursday
 *   Night Football start/sit offer. Dismissal is stored in localStorage.
 *   The banner hides itself after `expiresAt`.
 *
 * Support popup:
 *   `supportPopup` shows a dismissible modal after the visitor completes
 *   their first simulation. Dismissal or a CTA click is stored in
 *   localStorage for `cooldownDays`. Preview with `?support_popup=1`.
 *   Reset stored dismissal with `?support_popup=reset`. Set `enabled` to
 *   false to hide the popup.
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
    label: 'Leave a tip',
    subtext: 'Tips keep the weekly simulator free and fast.',
  },
  playoffBreakdown: {
    enabled: true,
    url: 'https://buymeacoffee.com/blaneware/extras?extra=614445',
    priceLabel: '$7',
    title: 'Custom Playoff Start/Sit Breakdown',
    description:
      'Same-day start/sit calls for your Week 16/17 matchup, delivered before Thursday Night Football lock. The weekly simulator stays free.',
    cta: 'Get the $7 breakdown before TNF lock',
    postSimCta: '$7 Custom Playoff Breakdown: get my start/sit calls before TNF lock',
  },
  tnfBanner: {
    enabled: true,
    url: 'https://buymeacoffee.com/blaneware/extras?extra=614445',
    storageKey: 'ffls-tnf-banner-v1',
    expiresAt: '2026-12-25T05:00:00.000Z',
    message: 'TNF Eagles vs Texans is tomorrow — get a $7 same-day start/sit breakdown before lock',
    dismissLabel: 'Dismiss TNF offer',
  },
  supportPopup: {
    enabled: true,
    url: 'https://buymeacoffee.com/blaneware/extras?extra=614445',
    tipUrl: 'https://buymeacoffee.com/blaneware',
    postSimDelayMs: 1800,
    cooldownDays: 7,
    storageKey: 'ffls-support-popup-v1',
    previewParam: 'support_popup',
    eyebrow: 'TNF lock is tomorrow',
    title: 'Get start/sit calls before kickoff',
    body: 'You just ran the simulator. A $7 custom playoff breakdown covers your start/sit calls before Thursday Night Football lock.',
    paymentLabel: 'Pay with',
    paymentMethods: ['Apple Pay', 'Google Pay', 'Cash App Pay', 'Link', 'Credit / Debit Card'],
    paymentNote: '1-click checkout on Buy Me a Coffee.',
    cta: 'Get the $7 breakdown before TNF lock',
    tipCta: 'Leave a tip instead',
    dismiss: 'No thanks, keep using the simulator',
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
