# 2027 Offseason Architecture & Pricing Spec

Weekly Custom Roster Brief — planned paid product for the 2027 season. The 2026 simulator stays free. This note is the offseason rollout plan, not a live checkout.

## Product

A personalized Tuesday morning email, targeted for about **7 AM CST**, right after Monday Night Football. Each brief is built around the subscriber’s roster and covers:

- New injuries
- Depth-chart and starter shifts
- Snap and touch-share swings
- Trades
- Schedule changes
- Early start/sit flags for the upcoming week

Copy stays in the product voice: insights and projections only. Never guarantee fantasy or betting results.

## Pricing to test

| Option | Range | Notes |
| --- | --- | --- |
| Monthly | **$6–$9/mo** | Easy cancel during the season |
| Season Pass | **$25–$29** | One payment for the 2027 regular season |

Waitlist interest is collected in the Go Pro modal before any price is locked. Checkout stays off until Stripe is wired.

## Billing

- **Stripe Checkout** for first purchase
- **Stripe Customer Portal** for plan changes, payment method updates, and cancel
- No custom card form in the simulator

## Delivery

- Scheduled **Tuesday ~7 AM CST** sends after Monday Night Football
- One brief per subscribed roster / scoring format
- Transactional email provider TBD in the offseason; the 2026 site does not send these briefs

## Roster sync

1. **Sleeper public API auto-sync first** — username + league, read-only, no Sleeper password
2. **Manual / import rosters for ESPN and Yahoo** — paste, screenshot, or later official import paths
3. Scoring format captured at signup: PPR, Half, Std, TE+

## Data feeds

Use verified live sources for:

- Injuries
- Depth charts
- Snap and touch share
- Trades

If a feed is late or incomplete, the brief should say so instead of filling gaps with guesses.

## 2026 waitlist (zero backend)

The current site has no dedicated waitlist server. Go Pro stores interest on-device and, when the existing Google Form URL is configured, POSTs a `pro_waitlist` row through that same form. The free playoff cheat-sheet email bar is a separate flow. Confirmation copy must stay honest: form submit vs local preview, and no fake “email sent” claim.

## Compliance

- **Disclaimer:** insights and projections only; no guaranteed fantasy or betting results
- **Privacy:** collect email, scoring format, and optional Sleeper username only; no extra personal profile fields
- **Unsubscribe:** every 2027 brief needs a one-click unsubscribe and a suppressed-send list before the first paid delivery
- **Payments:** Stripe handles cards; the simulator never stores payment details

## Post-Week-18 domain / rebrand tie-in

After Week 18, evaluate a custom domain and product name for the brief and paid tier. Candidates to check:

- `bwareff.com`
- `bwarefantasy.com`
- `askbwareff.com`
- `askbwarefantasy.com`

Keep the free simulator reachable during any rebrand. Point waitlist, Stripe, and Tuesday sends at the chosen domain only after DNS, email authentication, and unsubscribe pages are in place.

## Offseason sequence

1. Keep collecting waitlist interest with honest local/form confirmation
2. Lock a pricing test (`$6–$9/mo` vs `$25–$29 Season Pass`)
3. Stand up Stripe Checkout + Customer Portal
4. Build Sleeper auto-sync, then ESPN/Yahoo manual import
5. Connect verified injury, depth-chart, usage, and trade feeds
6. Schedule Tuesday ~7 AM CST sends with disclaimer, privacy, and unsubscribe
7. After Week 18, decide the custom domain / rebrand and cut over
