import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const rankings = await server.ssrLoadModule('/src/lib/rankings.ts')
  const scoring = await server.ssrLoadModule('/src/lib/scoring.ts')
  const players = await server.ssrLoadModule('/src/data/players.ts')
  const injuries = await server.ssrLoadModule('/src/lib/injuries.ts')
  const projections = await server.ssrLoadModule('/src/lib/projections.ts')

  const ppr = scoring.presetSettings('ppr')
  const half = scoring.presetSettings('half')
  const standard = scoring.presetSettings('standard')
  const allen = players.PLAYERS.find((player) => player.name === 'Josh Allen')
  const chase = players.PLAYERS.find((player) => player.name === "Ja'Marr Chase")
  const puka = players.PLAYERS.find((player) => player.name === 'Puka Nacua')
  const kelce = players.PLAYERS.find((player) => player.name === 'Travis Kelce')
  const chiefs = players.PLAYERS.find((player) => player.name === 'Chiefs D/ST')
  assert(allen && chase && puka && kelce && chiefs, 'Expected rankings fixture players')

  assert(rankings.remainingWeeks(16).join(',') === '16,17,18', 'Week 16 ROS should cover weeks 16-18')
  assert(rankings.remainingWeeks(18).join(',') === '18', 'Week 18 ROS should be Week 18 only')
  assert(rankings.rosRangeLabel(16) === 'Weeks 16–18', 'Week 16 ROS label mismatch')
  assert(rankings.rosRangeLabel(18) === 'Week 18', 'Week 18 ROS label should stay Week 18')
  assert(
    rankings.rosCaption(16) === 'Simulator sum of remaining weeks 16–18',
    `ROS caption mismatch: ${rankings.rosCaption(16)}`,
  )
  assert(rankings.rosCaption(18).includes('Week 18'), 'Week 18 ROS caption should stay transparent')

  const week16Allen = projections.projectPlayer(allen, 16, ppr).points
  const week17Allen = projections.projectPlayer(allen, 17, ppr).points
  const week18Allen = projections.projectPlayer(allen, 18, ppr).points
  const rosAllen = rankings.rosPointsForPlayer(allen, 16, ppr)
  assert(
    Math.abs(rosAllen - (week16Allen + week17Allen + week18Allen)) < 1e-9,
    `Allen ROS ${rosAllen} should equal weeks 16-18 sum`,
  )
  const week18Only = rankings.rosPointsForPlayer(allen, 18, ppr)
  assert(Math.abs(week18Only - week18Allen) < 1e-9, 'Week 18 ROS should equal the Week 18 projection')

  const rosHalf = rankings.rosPointsForPlayer(chase, 16, half)
  const rosStd = rankings.rosPointsForPlayer(chase, 16, standard)
  const rosPpr = rankings.rosPointsForPlayer(chase, 16, ppr)
  assert(rosPpr !== rosHalf && rosHalf !== rosStd, 'ROS sums should recalculate for PPR, Half, and Std')

  const clustered = rankings.assignTiers([21.4, 21.2, 21.0, 16.1, 15.9, 15.8, 9.2, 9.0, 8.9])
  assert(clustered[0] === 1, 'Top player should start in Tier 1')
  assert(clustered.every((tier, index) => index === 0 || tier >= clustered[index - 1]), 'Tiers should be monotonic')
  assert(new Set(clustered).size >= 3, `Expected at least 3 tiers from clear drop-offs, got ${clustered.join(',')}`)
  assert(clustered[0] === clustered[1] && clustered[1] === clustered[2], 'Close elite projections should share a tier')
  assert(clustered[clustered.length - 1] > clustered[0], 'The bottom cluster should land in a later tier')
  assert(clustered[6] > clustered[2], 'A later projection cliff should open a new tier')

  const weekRows = rankings.buildRankingsRows(16, ppr, 'week', null, injuries.injuryFor)
  const baseQuery = {
    week: 16,
    scoring: ppr,
    horizon: 'week',
    posFilter: 'ALL',
    query: '',
    hideUnavailable: true,
    sortKey: 'proj',
    liveInjuries: null,
    injuryFor: injuries.injuryFor,
  }
  const hidden = rankings.filterAndSortRankings(weekRows, baseQuery)
  assert(!hidden.some((row) => row.player.id === puka.id), 'Hide OUT/IR should keep Puka Nacua off default ranks')
  assert(hidden.every((row) => !row.unavailable), 'Default ranks should lead with available players')

  const searched = rankings.filterAndSortRankings(weekRows, { ...baseQuery, query: 'Puka' })
  assert(searched.some((row) => row.player.id === puka.id), 'Search should still find Puka Nacua while Hide OUT/IR is on')

  const shown = rankings.filterAndSortRankings(weekRows, { ...baseQuery, hideUnavailable: false })
  const pukaIndex = shown.findIndex((row) => row.player.id === puka.id)
  const firstUnavailable = shown.findIndex((row) => row.unavailable)
  assert(pukaIndex >= 0, 'Turning Hide OUT/IR off should list Puka Nacua')
  assert(firstUnavailable > 0, 'Unavailable players should sort after active players when shown')
  assert(shown.slice(0, firstUnavailable).every((row) => !row.unavailable), 'Active players should lead when OUT/IR is visible')

  const flex = rankings.filterAndSortRankings(weekRows, { ...baseQuery, posFilter: 'FLEX' })
  assert(flex.length > 0, 'FLEX filter should return players')
  assert(flex.every((row) => rankings.flexPositions().includes(row.player.pos)), 'FLEX should only include RB/WR/TE')
  assert(!flex.some((row) => row.player.pos === 'QB' || row.player.pos === 'K' || row.player.pos === 'DST'), 'FLEX should exclude QB/K/DST')

  const qb = rankings.filterAndSortRankings(weekRows, { ...baseQuery, posFilter: 'QB' })
  assert(qb.every((row) => row.player.pos === 'QB'), 'QB filter should only include quarterbacks')

  const wrRanked = rankings.rankingsWithTiers(
    rankings.filterAndSortRankings(weekRows, { ...baseQuery, posFilter: 'WR' }),
    'proj',
  )
  assert(wrRanked[0].rank === 1 && wrRanked[0].tier === 1, 'WR ranks should start at #1 / Tier 1')
  assert(wrRanked.every((row, index) => row.rank === index + 1), 'Ranks should be sequential after filtering')
  assert(new Set(wrRanked.map((row) => row.tier)).size >= 3, 'WR board should compute multiple live tiers')

  const rosRows = rankings.buildRankingsRows(16, ppr, 'ros', null, injuries.injuryFor)
  const rosAllenRow = rosRows.find((row) => row.player.id === allen.id)
  assert(rosAllenRow && Math.abs(rosAllenRow.points - rosAllen) < 1e-9, 'ROS row points should match the remaining-week sum')
  assert(rosAllenRow.matchup.games >= 1, 'ROS matchup should report remaining games')
  assert(rosAllenRow.matchup.label.includes('wk'), `ROS matchup label should mention remaining weeks: ${rosAllenRow.matchup.label}`)

  const tePremium = { ...ppr, tePremium: true }
  const kelcePpr = rankings.buildRankingsRows(16, ppr, 'week', null, injuries.injuryFor).find((row) => row.player.id === kelce.id)
  const kelceTe = rankings.buildRankingsRows(16, tePremium, 'week', null, injuries.injuryFor).find((row) => row.player.id === kelce.id)
  assert(kelcePpr && kelceTe && kelceTe.points > kelcePpr.points, 'TE+ should raise TE weekly projections')

  console.log('rankings checks passed: tiers, ROS sums, Hide OUT/IR, FLEX, and scoring sync')
} finally {
  await server.close()
}
