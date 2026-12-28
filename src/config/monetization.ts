/**
 * Owner monetization hooks for Fantasy Football Lineup Simulator.
 *
 * The core simulator stays 100% free. Drop real URLs into the placeholders
 * below — no other files need to change.
 *
 * Email capture, sponsor inquiries, and Pro waitlist (Google Forms):
 *   These POST to `googleForm.formResponseUrl`, which appends a row to
 *   the linked Google Sheet. Field entry IDs live in `googleForm.fields`.
 *   Leave `formResponseUrl` empty to keep signups on-device only.
 *   Optional webhook fallbacks (`emailEndpoint`, `sponsorEndpoint`) are used
 *   only when the Google Form URL is empty. The Pro waitlist uses type
 *   `pro_waitlist` and does not change the cheat-sheet email bar.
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
 *   `tipJar.url` points at the generic Buy Me a Coffee page.
 *   `playoffBreakdown.url` points at the $7 Custom Playoff Lineup Breakdown
 *   Shop item. Buttons and cards render only when that URL is non-empty, so
 *   the live site never shows a dead link.
 *
 * Support popup:
 *   `supportPopup` shows a dismissible visit modal after `delayMs`.
 *   The primary CTA is the $7 breakdown; the secondary CTA is a generic tip.
 *   Dismissal or a CTA click is stored in localStorage for `cooldownDays`.
 *   Preview with `?support_popup=1`. Reset stored dismissal with
 *   `?support_popup=reset`. Set `enabled` to false to hide the popup.
 *
 * TNF banner:
 *   `tnfBanner` is a slim dismissible top bar that links to the $7 breakdown.
 *   Dismissal is stored in localStorage. The bar hides after `hideAfter`.
 *
 * Go Pro:
 *   Set `pro.checkoutUrl` to a Stripe Payment Link.
 *   If checkout is empty, the Pro modal captures Weekly Custom Roster Brief
 *   waitlist interest in-modal. Signups save locally and POST to the existing
 *   Google Form when `googleForm.formResponseUrl` is set. The cheat-sheet
 *   email bar stays a separate flow.
 */
export const BUY_ME_A_COFFEE_TIP_URL = 'https://buymeacoffee.com/blaneware'
export const PLAYOFF_BREAKDOWN_URL = 'https://buymeacoffee.com/blaneware/extras?extra=614445'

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
      proWaitlist: 'pro_waitlist',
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
    url: BUY_ME_A_COFFEE_TIP_URL,
    label: 'Leave a tip',
    subtext: 'Tips keep the weekly simulator free and fast.',
  },
  playoffBreakdown: {
    enabled: true,
    url: PLAYOFF_BREAKDOWN_URL,
    priceLabel: '$7',
    title: 'Custom Playoff Start/Sit Breakdown',
    description:
      '10,000-sim deep dive on your Week 17/18 matchup, with start/sit calls before Thursday Night Football lock. The weekly simulator stays free.',
    cta: 'Get the $7 breakdown before TNF lock',
    postSimCta: '$7 Custom Playoff Breakdown: get my start/sit calls before TNF lock',
  },
  supportPopup: {
    enabled: true,
    url: PLAYOFF_BREAKDOWN_URL,
    tipUrl: BUY_ME_A_COFFEE_TIP_URL,
    delayMs: 1200,
    cooldownDays: 7,
    storageKey: 'ffls-support-popup-v1',
    previewParam: 'support_popup',
    eyebrow: 'TNF start/sit help · $7',
    title: 'Get your playoff calls before lock',
    body: 'The weekly simulator stays 100% free. For a custom start/sit breakdown, grab the $7 Shop item and get notes back before Thursday Night Football lock.',
    paymentLabel: 'Pay with',
    paymentMethods: ['Apple Pay', 'Google Pay', 'Cash App Pay', 'Link', 'Card'],
    paymentNote: 'Checkout is 1-click on Buy Me a Coffee. A tip is optional if you just want to support the free tool.',
    cta: 'Get the $7 breakdown before TNF lock',
    tipCta: 'Leave a tip instead',
    dismiss: 'No thanks, continue to simulator',
  },
  tnfBanner: {
    enabled: true,
    url: PLAYOFF_BREAKDOWN_URL,
    storageKey: 'ffls-tnf-banner-week17-v1',
    hideAfter: '2027-01-01T04:15:00.000Z',
    text: 'TNF Ravens vs Bengals is Thursday — get a $7 same-day start/sit breakdown before lock',
    textGameDay: 'TNF Ravens vs Bengals is tonight — get a $7 same-day start/sit breakdown before lock',
    cta: 'Get the $7 breakdown',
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
    priceLabel: '2027 waitlist',
    checkoutUrl: '',
    waitlistUrl: '',
    waitlistStorageKey: 'ffls-pro-waitlist-v1',
    sleeperUsernameStorageKey: 'ffls-sleeper-username-v1',
    plannedPricing: '$6–$9/mo or $25–$29 Season Pass',
    features: [
      'Tuesday ~7 AM CST brief, right after Monday Night Football',
      'New injuries and depth-chart / starter shifts on your roster',
      'Snap and touch-share swings, trades, and schedule changes',
      'Early start/sit flags for the upcoming week',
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
