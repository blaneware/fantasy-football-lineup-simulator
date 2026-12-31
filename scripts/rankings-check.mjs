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
  const projections = await server.ssrLoadModule('/src/lib/projections.ts')
  const scoring = await server.ssrLoadModule('/src/lib/scoring.ts')
  const players = await server.ssrLoadModule('/src/data/players.ts')
  const injuries = await server.ssrLoadModule('/src/lib/injuries.ts')
  const teams = await server.ssrLoadModule('/src/data/teams.ts')

  const ppr = scoring.presetSettings('ppr')
  const half = scoring.presetSettings('half')
  const standard = scoring.presetSettings('standard')
  const tePremium = { ...ppr, tePremium: true }

  assert(rankings.remainingWeeks(16).join(',') === '16,17,18', 'Week 16 ROS should cover weeks 16-18')
  assert(rankings.remainingWeeks(17).join(',') === '17,18', 'Week 17 ROS should cover weeks 17-18')
  assert(rankings.remainingWeeks(18).join(',') === '18', 'Week 18 ROS should be week 18 only')
  assert(rankings.rosHorizonLabel(16) === 'Simulator sum of remaining weeks 16–18', 'ROS label should stay transparent')
  assert(rankings.rosHorizonLabel(18) === 'Week 18 only', 'Week 18 ROS should be labeled cleanly')

  const allen = players.PLAYERS.find((player) => player.name === 'Josh Allen')
  const chase = players.PLAYERS.find((player) => player.name === "Ja'Marr Chase")
  const kelce = players.PLAYERS.find((player) => player.name === 'Travis Kelce')
  assert(allen && chase && kelce, 'Expected fixture players in the pool')

  const week16Allen = projections.projectPlayer(allen, 16, ppr)
  const week17Allen = projections.projectPlayer(allen, 17, ppr)
  const week18Allen = projections.projectPlayer(allen, 18, ppr)
  const rosAllen = rankings.projectRosPlayer(allen, 16, ppr)
  const expectedRos = week16Allen.points + week17Allen.points + week18Allen.points
  assert(Math.abs(rosAllen.points - expectedRos) < 1e-9, `ROS sum mismatch: ${rosAllen.points} vs ${expectedRos}`)
  assert(
    Math.abs(rosAllen.floor - (week16Allen.floor + week17Allen.floor + week18Allen.floor)) < 1e-9,
    'ROS floor should sum remaining weekly floors',
  )

  const rosWeek18 = rankings.projectRosPlayer(allen, 18, ppr)
  assert(Math.abs(rosWeek18.points - week18Allen.points) < 1e-9, 'Week 18 ROS should equal the Week 18 projection')
  assert(rosWeek18.remaining.length === 1 && rosWeek18.remaining[0].week === 18, 'Week 18 ROS should list only Week 18')

  const rosHalf = rankings.projectRosPlayer(chase, 16, half)
  const rosStd = rankings.projectRosPlayer(chase, 16, standard)
  const rosPpr = rankings.projectRosPlayer(chase, 16, ppr)
  assert(rosPpr.points > rosHalf.points && rosHalf.points > rosStd.points, 'ROS totals should follow PPR / Half / Std scoring')

  const kelcePpr = rankings.projectRosPlayer(kelce, 16, ppr)
  const kelceTe = rankings.projectRosPlayer(kelce, 16, tePremium)
  assert(kelceTe.points > kelcePpr.points, 'TE+ should raise TE rest-of-season totals')

  const injuryStatus = (playerId) => injuries.snapshotInjury(playerId).status
  const hidden = rankings.buildRankRows({
    week: 16,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: '',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  const shown = rankings.buildRankRows({
    week: 16,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: '',
    hideOutIr: false,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  assert(hidden.length < shown.length, 'Hide OUT / IR should remove unavailable players')
  assert(
    hidden.every((row) => !rankings.isHiddenInjury(injuryStatus(row.player.id), true)),
    'Hidden OUT / IR list still contains unavailable players',
  )
  assert(
    shown.some((row) => rankings.isHiddenInjury(injuryStatus(row.player.id), true)),
    'Turning Hide OUT / IR off should restore injured players',
  )
  const willisHidden = rankings.buildRankRows({
    week: 17,
    scoring: ppr,
    horizon: 'week',
    filter: 'QB',
    query: 'malik willis',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  const willisShown = rankings.buildRankRows({
    week: 17,
    scoring: ppr,
    horizon: 'ros',
    filter: 'QB',
    query: 'malik willis',
    hideOutIr: false,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  assert(willisHidden.length === 0, 'Hide OUT / IR should drop Malik Willis from Week 17 rankings')
  const pukaHidden = rankings.buildRankRows({
    week: 17,
    scoring: ppr,
    horizon: 'week',
    filter: 'WR',
    query: 'puka nacua',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  assert(pukaHidden.length === 0, 'Hide OUT / IR should drop Puka Nacua from Week 17 rankings')
  const puka = players.PLAYERS.find((player) => player.name === 'Puka Nacua')
  assert(puka, 'Puka Nacua should stay in the player pool for search/import')
  assert(projections.projectPlayer(puka, 17, ppr).points === 0, 'IR players should not carry a startable projection')
  assert(willisShown.some((row) => row.player.name === 'Malik Willis'), 'Turning Hide OUT / IR off should still list Willis as IR')
  const mccordRows = rankings.buildRankRows({
    week: 17,
    scoring: ppr,
    horizon: 'week',
    filter: 'QB',
    query: 'kyle mccord',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  assert(mccordRows.some((row) => row.player.name === 'Kyle McCord' && row.player.team === 'MIA'), 'Kyle McCord should appear in Week 17 QB rankings')

  const flex = rankings.buildRankRows({
    week: 16,
    scoring: ppr,
    horizon: 'week',
    filter: 'FLEX',
    query: '',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  assert(flex.length > 0, 'FLEX rankings should not be empty')
  assert(
    flex.every((row) => row.player.pos === 'RB' || row.player.pos === 'WR' || row.player.pos === 'TE'),
    'FLEX should only include RB, WR, and TE',
  )

  const qb = rankings.buildRankRows({
    week: 16,
    scoring: ppr,
    horizon: 'ros',
    filter: 'QB',
    query: 'allen',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  assert(qb.some((row) => row.player.name === 'Josh Allen'), 'Search should match player name')
  assert(qb.every((row) => row.player.pos === 'QB'), 'QB filter leaked another position')

  const wrRows = rankings.buildRankRows({
    week: 16,
    scoring: ppr,
    horizon: 'week',
    filter: 'WR',
    query: '',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  assert(wrRows[0].rank === 1, 'Top WR should be rank 1')
  assert(wrRows.every((row, index) => row.rank === index + 1), 'Ranks should be consecutive')
  assert(wrRows[0].tier === 1, 'Tiers should start at 1')
  for (let index = 1; index < wrRows.length; index += 1) {
    assert(wrRows[index].tier >= wrRows[index - 1].tier, 'Tiers should not go backwards')
    assert(wrRows[index - 1].points >= wrRows[index].points, 'Default WR sort should be projection descending')
  }
  const uniqueTiers = new Set(wrRows.map((row) => row.tier))
  assert(uniqueTiers.size >= 2, 'WR rankings should split into more than one data-driven tier')
  assert(uniqueTiers.size <= 10, 'Tier count should stay compact')

  const allRows = rankings.buildRankRows({
    week: 16,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: '',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus,
    teamName: teams.teamLabel,
  })
  const allTiers = new Set(allRows.map((row) => row.tier))
  assert(allTiers.size >= 2, 'ALL rankings should split into more than one data-driven tier')
  assert(allTiers.size <= 10, 'ALL tier count should stay compact')

  const cliff = rankings.assignTiers([22, 21.6, 21.4, 14.1, 13.9, 13.7, 8.2, 8.0])
  assert(cliff[0] === 1 && cliff[3] > cliff[2] && cliff[6] > cliff[5], 'A clear projection cliff should open a new tier')

  console.log('rankings-check: ok')
} finally {
  await server.close()
}
