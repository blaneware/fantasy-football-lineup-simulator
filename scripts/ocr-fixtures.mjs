const STARTERS = [
  { slot: 'QB', name: 'J. Allen', meta: 'QB · BUF · vs NYJ', proj: '24.1', color: '#7c5cbf' },
  { slot: 'RB', name: 'B. Robinson', meta: 'RB · ATL · vs TB', proj: '18.4', color: '#2aa7a0' },
  { slot: 'RB', name: 'C. McCaffrey', meta: 'RB · SF · @ LAR', proj: '16.2', color: '#2aa7a0' },
  { slot: 'WR', name: 'A. St. Brown', meta: 'WR · DET · vs NYG', proj: '17.8', color: '#3aa36a' },
  { slot: 'WR', name: 'J. Chase', meta: 'WR · CIN · vs CLE', proj: '16.9', color: '#3aa36a' },
  { slot: 'TE', name: 'T. McBride', meta: 'TE · ARI · vs SEA', proj: '12.4', color: '#c45b8c' },
  { slot: 'FLEX', name: 'D. Henry', meta: 'RB · BAL · @ PIT', proj: '15.1', color: '#8b93a7' },
  { slot: 'K', name: 'K. Fairbairn', meta: 'K · HOU · vs IND', proj: '8.6', color: '#d08a3a' },
  { slot: 'DEF', name: 'Seahawks', meta: 'DEF · SEA · vs LAR', proj: '7.2', color: '#5b6fd6' },
]

function phoneShell({ bg, color, title, body, nav, extraCss = '' }) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; width: 390px; height: 844px; overflow: hidden; background: ${bg}; color: ${color}; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .status { height: 44px; display: flex; justify-content: space-between; align-items: flex-end; padding: 0 18px 8px; font-size: 14px; font-weight: 700; }
  .title { padding: 6px 16px 8px; font-size: 22px; font-weight: 750; }
  ${extraCss}
  .nav { position: absolute; left: 0; right: 0; bottom: 0; height: 62px; display: flex; justify-content: space-around; align-items: center; font-size: 11px; }
</style>
</head>
<body>
  <div class="status"><span>9:41</span><span>LTE 5G</span></div>
  <div class="title">${title}</div>
  ${body}
  <div class="nav">${nav}</div>
</body>
</html>`
}

export const FIXTURES = [
  {
    id: 'sleeper-dark',
    expected: ['Josh Allen', 'Bijan Robinson', 'Christian McCaffrey', 'Amon-Ra St. Brown', "Ja'Marr Chase", 'Trey McBride', 'Derrick Henry', "Ka'imi Fairbairn", 'Seahawks D/ST'],
    forbidden: ['Keenan Allen', 'Broncos D/ST'],
    html: phoneShell({
      bg: '#1c1f2b',
      color: '#f4f7ff',
      title: 'My Team',
      nav: '<span>Home</span><span>Matchup</span><span>Team</span><span>Players</span><span>League</span>',
      extraCss: `
        .nav { background: #141722; color: #9aa3b8; }
        .row { display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-bottom: 1px solid #2a2f40; }
        .avatar { width: 36px; height: 36px; border-radius: 50%; background: #3a4158; flex: none; }
        .slot { width: 38px; text-align: center; font-size: 11px; font-weight: 800; border-radius: 6px; padding: 4px 0; color: #fff; }
        .name { font-size: 15px; font-weight: 700; }
        .meta { font-size: 11px; color: #9aa3b8; margin-top: 2px; }
        .proj { margin-left: auto; font-size: 15px; font-weight: 700; }
      `,
      body: STARTERS.map((row) => `
        <div class="row">
          <div class="slot" style="background:${row.color}">${row.slot}</div>
          <div class="avatar"></div>
          <div><div class="name">${row.name}</div><div class="meta">${row.meta}</div></div>
          <div class="proj">${row.proj}</div>
        </div>`).join(''),
    }),
  },
  {
    id: 'espn-light',
    expected: ['Josh Allen', 'Jahmyr Gibbs', 'Bijan Robinson', 'Puka Nacua', 'CeeDee Lamb', 'Trey McBride', "Ja'Marr Chase", 'Brandon Aubrey', 'Broncos D/ST'],
    forbidden: ['Seahawks D/ST', 'Bears D/ST'],
    html: phoneShell({
      bg: '#ffffff',
      color: '#111827',
      title: 'EDIT STARTERS',
      nav: '<span>Roster</span><span>Matchup</span><span>Players</span><span>League</span>',
      extraCss: `
        .nav { background: #f3f4f6; color: #6b7280; }
        .row { display: flex; align-items: center; gap: 10px; padding: 9px 14px; border-bottom: 1px solid #e5e7eb; }
        .pill { border: 1.5px solid #2563eb; color: #2563eb; border-radius: 999px; padding: 4px 8px; font-size: 11px; font-weight: 700; min-width: 42px; text-align: center; }
        .avatar { width: 34px; height: 34px; border-radius: 50%; background: #d1d5db; }
        .name { font-size: 15px; font-weight: 700; }
        .meta { font-size: 11px; color: #6b7280; }
        .proj { margin-left: auto; font-weight: 700; }
        .tag { font-size: 10px; background: #fee2e2; color: #b91c1c; border-radius: 4px; padding: 1px 4px; margin-left: 4px; }
      `,
      body: `
        <div class="row"><div class="pill">QB</div><div class="avatar"></div><div><div class="name">Josh Allen QB</div><div class="meta">Sun 1:00 PM vs NYJ</div></div><div class="proj">24.1</div></div>
        <div class="row"><div class="pill">RB</div><div class="avatar"></div><div><div class="name">Jahmyr Gibbs RB</div><div class="meta">Sun 1:00 PM @ CHI</div></div><div class="proj">18.2</div></div>
        <div class="row"><div class="pill">RB</div><div class="avatar"></div><div><div class="name">Bijan Robinson RB</div><div class="meta">Sun 1:00 PM vs TB</div></div><div class="proj">17.4</div></div>
        <div class="row"><div class="pill">WR</div><div class="avatar"></div><div><div class="name">Puka Nacua WR</div><div class="meta">Sun 4:25 PM vs Seahawks</div></div><div class="proj">16.8</div></div>
        <div class="row"><div class="pill">WR</div><div class="avatar"></div><div><div class="name">C. Lamb WR</div><div class="meta">Sun 4:05 PM vs NYG</div></div><div class="proj">16.2</div></div>
        <div class="row"><div class="pill">TE</div><div class="avatar"></div><div><div class="name">Trey McBride TE <span class="tag">Q</span></div><div class="meta">Sun 4:05 PM vs SEA</div></div><div class="proj">12.1</div></div>
        <div class="row"><div class="pill">FLEX</div><div class="avatar"></div><div><div class="name">Ja'Marr Chase WR <span class="tag">IR</span></div><div class="meta">Sun 1:00 PM vs CLE</div></div><div class="proj">0.0</div></div>
        <div class="row"><div class="pill">K</div><div class="avatar"></div><div><div class="name">Brandon Aubrey K</div><div class="meta">Sun 1:00 PM vs PHI</div></div><div class="proj">8.4</div></div>
        <div class="row"><div class="pill">D/ST</div><div class="avatar"></div><div><div class="name">Broncos D/ST</div><div class="meta">Sun 4:25 PM vs LAC</div></div><div class="proj">7.1</div></div>
      `,
    }),
  },
  {
    id: 'yahoo-dark',
    expected: ['Lamar Jackson', 'Saquon Barkley', 'CeeDee Lamb', 'Amon-Ra St. Brown', 'Brock Bowers', 'Justin Jefferson', 'Brandon Aubrey', 'Chiefs D/ST'],
    forbidden: ['Ravens D/ST'],
    html: phoneShell({
      bg: '#160b24',
      color: '#f8f5ff',
      title: 'Starting Lineup',
      nav: '<span>Home</span><span>Matchup</span><span>Team</span><span>Players</span><span>League</span>',
      extraCss: `
        .nav { background: #0e0718; color: #c4b5fd; }
        .row { display: flex; align-items: center; gap: 10px; padding: 9px 14px; border-bottom: 1px solid #2e1b45; }
        .slot { width: 46px; text-align: center; font-size: 11px; font-weight: 800; border-radius: 6px; padding: 4px 0; background: #6d28d9; }
        .avatar { width: 34px; height: 34px; border-radius: 50%; background: #3b2760; }
        .name { font-size: 17px; font-weight: 700; letter-spacing: 0.01em; }
        .meta { font-size: 12px; color: #ddd6fe; }
        .proj { margin-left: auto; font-weight: 700; }
      `,
      body: `
        <div class="row"><div class="slot">QB</div><div class="avatar"></div><div><div class="name">L. Jackson</div><div class="meta">QB · BAL · vs CIN</div></div><div class="proj">23.8</div></div>
        <div class="row"><div class="slot">RB</div><div class="avatar"></div><div><div class="name">Saquon Barkley</div><div class="meta">RB · PHI · vs WAS</div></div><div class="proj">17.1</div></div>
        <div class="row"><div class="slot">WR</div><div class="avatar"></div><div><div class="name">C. Lamb</div><div class="meta">WR · DAL · vs NYG</div></div><div class="proj">16.4</div></div>
        <div class="row"><div class="slot">WR</div><div class="avatar"></div><div><div class="name">A. St. Brown</div><div class="meta">WR · DET · vs CHI</div></div><div class="proj">15.9</div></div>
        <div class="row"><div class="slot">TE</div><div class="avatar"></div><div><div class="name">B. Bowers</div><div class="meta">TE · LV · @ DEN</div></div><div class="proj">13.2</div></div>
        <div class="row"><div class="slot">W/R/T</div><div class="avatar"></div><div><div class="name">Justin Jefferson</div><div class="meta">WR · MIN · vs GB Q</div></div><div class="proj">16.0</div></div>
        <div class="row"><div class="slot">K</div><div class="avatar"></div><div><div class="name">B. Aubrey</div><div class="meta">K · DAL · vs NYG</div></div><div class="proj">8.8</div></div>
        <div class="row"><div class="slot">DEF</div><div class="avatar"></div><div><div class="name">Chiefs D/ST</div><div class="meta">KC · vs HOU</div></div><div class="proj">7.4</div></div>
      `,
    }),
  },
  {
    id: 'h2h-two-column',
    expected: ['Josh Allen', 'Jahmyr Gibbs', 'Puka Nacua', 'Trey McBride', 'Bijan Robinson', 'Brandon Aubrey', 'Bills D/ST'],
    forbidden: ['Patrick Mahomes', 'Justin Jefferson', 'Ja\'Marr Chase', 'Chiefs D/ST'],
    html: `<!doctype html>
<html><head><meta charset="utf-8" /><style>
  html, body { margin: 0; width: 390px; height: 844px; overflow: hidden; background: #0b1220; color: #f8fafc; font-family: Arial, sans-serif; }
  .status { padding: 14px 16px 6px; display: flex; justify-content: space-between; font-weight: 700; }
  h1 { font-size: 18px; margin: 8px 16px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 0 10px; }
  .side h2 { font-size: 13px; margin: 0 0 8px; color: #93c5fd; }
  .row { padding: 7px 0; border-bottom: 1px solid #1f2a44; font-size: 13px; }
  .slot { color: #67e8f9; font-weight: 700; margin-right: 6px; }
</style></head>
<body>
  <div class="status"><span>9:41</span><span>5G</span></div>
  <h1>Week 16 Matchup</h1>
  <div class="cols">
    <div class="side">
      <h2>Your Team</h2>
      <div class="row"><span class="slot">QB</span>Josh Allen</div>
      <div class="row"><span class="slot">RB</span>Jahmyr Gibbs</div>
      <div class="row"><span class="slot">WR</span>Puka Nacua</div>
      <div class="row"><span class="slot">TE</span>Trey McBride</div>
      <div class="row"><span class="slot">FLEX</span>Bijan Robinson</div>
      <div class="row"><span class="slot">K</span>Brandon Aubrey</div>
      <div class="row"><span class="slot">DEF</span>Bills D/ST</div>
    </div>
    <div class="side">
      <h2>Opponent</h2>
      <div class="row"><span class="slot">QB</span>Patrick Mahomes</div>
      <div class="row"><span class="slot">RB</span>Saquon Barkley</div>
      <div class="row"><span class="slot">WR</span>Justin Jefferson</div>
      <div class="row"><span class="slot">TE</span>Travis Kelce</div>
      <div class="row"><span class="slot">FLEX</span>Ja'Marr Chase</div>
      <div class="row"><span class="slot">K</span>Harrison Butker</div>
      <div class="row"><span class="slot">DEF</span>Chiefs D/ST</div>
    </div>
  </div>
</body></html>`,
  },
  {
    id: 'clean-full-names',
    expected: ['Josh Allen', 'Jahmyr Gibbs', 'Puka Nacua', 'Trey McBride', 'Bijan Robinson', 'Brandon Aubrey', 'Chiefs D/ST'],
    forbidden: [],
    html: phoneShell({
      bg: '#0b1220',
      color: '#f4f7ff',
      title: 'STARTERS',
      nav: '<span>Home</span><span>Team</span><span>League</span>',
      extraCss: `.row { padding: 12px 18px; font-size: 20px; } .nav { color: #94a3b8; }`,
      body: `
        <div class="row">QB Josh Allen BUF</div>
        <div class="row">RB Jahmyr Gibbs DET</div>
        <div class="row">WR Puka Nacua LAR</div>
        <div class="row">TE Trey McBride ARI</div>
        <div class="row">FLEX Bijan Robinson ATL</div>
        <div class="row">K Brandon Aubrey DAL</div>
        <div class="row">DST Chiefs KC</div>
      `,
    }),
  },
  {
    id: 'news-false-positive',
    expected: ['Josh Allen', 'Jahmyr Gibbs', 'Puka Nacua', 'Trey McBride', 'CeeDee Lamb', 'Brandon Aubrey', 'Broncos D/ST'],
    forbidden: ['Bijan Robinson', 'Texans D/ST'],
    html: phoneShell({
      bg: '#111827',
      color: '#f9fafb',
      title: 'My Team',
      nav: '<span>Home</span><span>Matchup</span><span>Team</span>',
      extraCss: `
        .note { margin: 8px 16px; padding: 8px 10px; background: #1f2937; border-radius: 8px; font-size: 13px; }
        .row { padding: 10px 16px; font-size: 16px; border-bottom: 1px solid #1f2937; }
        .nav { color: #9ca3af; }
      `,
      body: `
        <div class="note">Start Bijan over Gibbs this week. Opponent defense: vs Texans</div>
        <div class="row">QB Josh Allen BUF</div>
        <div class="row">RB Jahmyr Gibbs DET</div>
        <div class="row">WR Puka Nacua LAR</div>
        <div class="row">WR CeeDee Lamb DAL</div>
        <div class="row">TE Trey McBride ARI</div>
        <div class="row">K Brandon Aubrey DAL</div>
        <div class="row">DEF Broncos D/ST vs LAC</div>
      `,
    }),
  },
]
