# Fantasy Football Lineup Simulator

A fantasy football lineup simulator and weekly scoring projector. On load, resume, and Home Screen relaunch it opens on the live NFL week and pulls that week’s opponents from ESPN’s public scoreboard, with the built-in slate used only if the live feed is unavailable. Weekly projections use an equal blend of Sleeper’s public Rotowire feed and ESPN’s public weekly projections. FantasyPros is omitted because its API requires a key and its terms restrict republishing. Pick any week from the week strip, build a custom roster, import a Sleeper / ESPN / Yahoo lineup, and run client-side projections plus a 10,000-trial head-to-head simulation. Use the top **Player vs. Player · Start or Sit**, **Lineup vs. Lineup**, and **Rankings, Projections & Stats** switcher to compare 2–4 players, simulate full lineups, or scan weekly and rest-of-season ranks.

**Rankings** follows the selected week and scoring. Weekly mode uses that week's Sleeper/ESPN consensus projection when available. ROS mode sums remaining weeks through Week 18. Position filters, live search, sortable floor/median/ceiling columns, data-driven tiers, and a default-on **Hide OUT / IR** toggle keep the board readable. Out, IR, PUP, suspended, exempt, and released players stay off projected lists. **+ Compare** sends up to 4 players into Start/Sit.

## Run

```bash
npm install
npm run dev
```

The core simulator is free and needs no login. A 500-player 2026 pool with current NFL teams, live weekly opponents, injury tags, bye weeks, and defense-vs-position ranks ships with the app. On load, the browser refreshes teams and headshot IDs from Sleeper’s public player catalog, injury badges from ESPN and Sleeper, and the current week plus matchups from ESPN’s public scoreboard. Weekly projections keep ESPN zeros in the Sleeper/ESPN blend, then apply status adjustments: Out/IR/PUP players go to 0, Doubtful is heavily discounted, Questionable is modestly discounted, and vacated starter volume moves to the next healthy depth-chart teammate when the live feeds have not already absorbed it. After a game is final, that team's players switch from projections to Week actuals, show a PLAYED/Final label, and drop off the default start rankings. Unplayed games show kickoff times in CST. If a live feed cannot be reached, the bundled snapshot stays in place. Rebuild the snapshot with `npm run refresh-players`.

## Hosting

The public site is meant to live at `https://fflineupsimulator.blaneware.com` on GitHub Pages. `public/CNAME` binds that custom domain, and `.github/workflows/deploy-pages.yml` builds and deploys `dist/` on pushes to `main`. The existing Grok Build deployment can stay online as a second host.

## League import

- **Sleeper:** public read-only API. Enter a username, pick a 2026 league (falls back to 2025), and import roster, slots, and scoring. The last username and league stay on this device, with a one-tap **Sync again** refresh.
- **ESPN:** public leagues load from a numeric League ID or a full ESPN Fantasy URL, at the same front-door as Sleeper. The League ID is the `leagueId=` value in the ESPN URL. After lookup, pick your team. The last public League ID and team stay on this device for **Sync again**. Private-league cookies stay behind a collapsed **Private league?** toggle and only work when a host runs the local `/api/espn-league` proxy. The public GitHub Pages site never asks for an ESPN password and does not show cookie fields or dead proxy buttons.
- **Yahoo:** paste a roster or upload a screenshot. A live **Connect Yahoo** button appears only when the local `/api/yahoo/status` route reports that server OAuth is configured. GitHub Pages has no Yahoo API routes, so the public site uses paste and screenshot with honest copy instead of a 404 login link.
- **Private ESPN and Yahoo on the public site:** **Paste Roster** and **Upload Screenshot** are the immediate fallback. Sleeper and public ESPN sync directly today; private ESPN and Yahoo wait on backend sync.
- **Screenshot:** **Upload Screenshot** from ESPN, Yahoo, Sleeper, or another app. OCR runs in the browser with `tesseract.js`, which loads only when you use Screenshot. The image stays on the device. Abbreviated names like `F. Last` are matched with position/team cues, bench players stay labeled separately, and a second screenshot can be added to merge starters with bench. Review the matched players, swap or pick ambiguous names, then load the roster into the simulator.

## Monetization hooks

Edit `src/config/monetization.ts` to manage owner hooks. Email signups, sponsor inquiries, and Go Pro waitlist interest POST to the published Google Form (`googleForm.formResponseUrl`) and land in the linked Google Sheet. The Go Pro modal pitches the planned 2027 Weekly Custom Roster Brief and keeps waitlist capture separate from the free playoff cheat-sheet email bar. If the form URL is empty, waitlist signups stay on-device in preview mode. Keep `partner.mode` on `"invite"` for the open sponsorship callout, or switch it to `"live"` to show a signed partner banner. See `docs/weekly-roster-brief-plan.md` for the 2027 offseason architecture and pricing plan.

`playoffBreakdown.url` points at the $7 Custom Playoff Lineup Breakdown Shop item (`https://buymeacoffee.com/blaneware/extras?extra=614445`). `tipJar.url` stays on the generic tip page (`https://buymeacoffee.com/blaneware`). Those buttons and cards stay hidden if a URL is cleared. The weekly simulator stays free.

`supportPopup` still opens shortly after a visit. The primary button is the $7 breakdown; the secondary button is a generic tip. Toggle it with `supportPopup.enabled`, and edit the URLs, delay, cooldown, payment methods, and copy in the same file. Preview the modal with `?support_popup=1`, or clear a stored dismissal with `?support_popup=reset`.

`tnfBanner` is a slim dismissible top bar for the current week’s Thursday Night Football game, using the live ESPN kickoff. It links to the $7 breakdown and hides after dismissal or after that game’s window ends.
