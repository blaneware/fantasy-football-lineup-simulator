/**
 * Owner monetization hooks for Fantasy Football Lineup Simulator.
 *
 * The core simulator stays 100% free. Drop real URLs into the placeholders
 * below — no other files need to change.
 *
 * Email capture:
 *   Set `emailEndpoint` to a Beehiiv, ConvertKit, or webhook URL that accepts
 *   POST JSON `{ "email": "you@example.com", "source": "lineup-simulator" }`.
 *   Leave it empty to keep signups on-device only.
 *
 * Partner slot:
 *   `partner.mode = "invite"` shows the open sponsorship invite.
 *   `partner.mode = "live"` swaps in a signed partner banner using `partner.live`.
 *   Set `partner.enabled` to false to hide the slot.
 *
 * Sponsor inquiries:
 *   Set `sponsorEndpoint` to a webhook that accepts the inquiry JSON.
 *   `sponsorContactUrl` can point at a hosted form if you prefer.
 *   `sponsorEmail` is owner-only wiring and is never rendered on the page.
 *   Leave all three empty to keep inquiries on-device with a local confirmation.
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

export interface SponsorInquiry {
  name: string
  company: string
  email: string
  interest: PartnershipInterest
  message: string
  savedAt: number
}
