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
 * Featured partner:
 *   Replace `partner.href` with an affiliate / sponsorship URL.
 *   Set `partner.enabled` to false to hide the slot.
 *
 * Go Pro:
 *   Set `pro.checkoutUrl` to a Stripe Payment Link.
 *   If checkout is empty, the Pro modal uses `pro.waitlistUrl` or the email bar.
 */
export const monetization = {
  emailEndpoint: '',
  emailStorageKey: 'ffls-start-sit-email-v1',
  partner: {
    enabled: true,
    eyebrow: 'Sponsored',
    title: 'Featured Partner',
    body: 'A weekly DFS slate or sportsbook offer can live here. Swap in your partner name, perk, and affiliate URL.',
    cta: 'View partner offer',
    href: '',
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
