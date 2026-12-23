# Fantasy Football Lineup Simulator

A 2026 fantasy football lineup simulator and weekly scoring projector. Pick any week, build a custom roster, import a Sleeper / ESPN / Yahoo lineup, and run client-side projections plus a 10,000-trial head-to-head simulation.

## Run

```bash
npm install
npm run dev
```

The core simulator is free and needs no login. A 300-player 2026 pool with current NFL teams and Week 16 opponents, Week 16 injury tags, official schedule and bye weeks, and defense-vs-position ranks ship with the app. Injury badges refresh from ESPN’s public feed when available and fall back to the bundled snapshot.

## Hosting

The public site is meant to live at `https://fflineupsimulator.blaneware.com` on GitHub Pages. `public/CNAME` binds that custom domain, and `.github/workflows/deploy-pages.yml` builds and deploys `dist/` on pushes to `main`. The existing Grok Build deployment can stay online as a second host.

## League import

- **Sleeper:** public read-only API. Enter a username, pick a 2026 league (falls back to 2025), and import roster, slots, and scoring.
- **ESPN:** enter a league ID for public leagues. Private leagues can use optional `espn_s2` + `SWID` through the local `/api/espn-league` proxy, or **Paste ESPN Roster**.
- **Yahoo:** paste a roster table/CSV immediately. Live OAuth sync reads `YAHOO_CLIENT_ID` and `YAHOO_CLIENT_SECRET` on the server. When those are unset, the UI shows **Connect Yahoo (requires Yahoo Developer App credentials)**.

## Monetization hooks

Edit `src/config/monetization.ts` to manage owner hooks. Email signups and sponsor inquiries POST to the published Google Form (`googleForm.formResponseUrl`) and land in the linked Google Sheet. Keep `partner.mode` on `"invite"` for the open sponsorship callout, or switch it to `"live"` to show a signed partner banner.

`tipJar.url` and `playoffBreakdown.url` point at `https://buymeacoffee.com/blaneware`. Those buttons and cards stay hidden if a URL is cleared. The weekly simulator stays free.

`supportPopup` shows a dismissible visit modal that invites a Buy Me a Coffee tip via Apple Pay, Google Pay, Cash App Pay, Link, or card. Toggle it with `supportPopup.enabled`, and edit the URL, delay, cooldown, payment methods, and copy in the same file. Preview the modal with `?support_popup=1`, or clear a stored dismissal with `?support_popup=reset`.
