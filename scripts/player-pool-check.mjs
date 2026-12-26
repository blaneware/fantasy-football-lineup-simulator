import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const players = await server.ssrLoadModule('/src/data/players.ts')
  const rankings = await server.ssrLoadModule('/src/lib/rankings.ts')
  const projections = await server.ssrLoadModule('/src/lib/projections.ts')
  const scoring = await server.ssrLoadModule('/src/lib/scoring.ts')
  const matchup = await server.ssrLoadModule('/src/lib/matchup.ts')
  const names = await server.ssrLoadModule('/src/lib/names.ts')
  const injuries = await server.ssrLoadModule('/src/lib/injuries.ts')
  const teams = await server.ssrLoadModule('/src/data/teams.ts')
  const schedule = await server.ssrLoadModule('/src/data/schedule.ts')

  assert(players.PLAYERS.length >= 490 && players.PLAYERS.length <= 530, `Pool should be about 500, got ${players.PLAYERS.length}`)
  const ids = new Set(players.PLAYERS.map((player) => player.id))
  assert(ids.size === players.PLAYERS.length, 'Player IDs should stay unique')

  const robinson = players.PLAYERS.find((player) => player.name === 'Brian Robinson Jr.')
  const mixon = players.PLAYERS.find((player) => player.name === 'Joe Mixon')
  const evans = players.PLAYERS.find((player) => player.name === 'Mike Evans')
  assert(robinson && mixon && evans, 'Expanded pool should include Robinson, Mixon, and Evans')
  assert(robinson.team === 'ATL' && robinson.pos === 'RB', 'Brian Robinson Jr. should be ATL RB')
  assert(mixon.team === 'SEA' && mixon.pos === 'RB', 'Joe Mixon should be SEA RB')
  assert(evans.team === 'SF' && evans.pos === 'WR', 'Mike Evans should be SF WR')

  const ppr = scoring.presetSettings('ppr')
  schedule.clearLiveSchedule()
  const week16 = matchup.matchupSummary(projections.projectPlayer(robinson, 16, ppr))
  assert(week16.opponent === 'TB' && week16.home === true, `Brian Robinson Jr. Week 16 should be vs TB, got ${week16.label}`)

  const found = names.matchPlayer('Brian Robinson Jr.', 'ATL', 'RB')
  assert(found?.id === robinson.id, 'Name match should find Brian Robinson Jr.')
  assert(names.matchPlayer('Brian Robinson', 'ATL', 'RB')?.id === robinson.id, 'Suffix-free search should still find Brian Robinson Jr.')

  const rows = rankings.buildRankRows({
    week: 16,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: 'brian robinson',
    hideOutIr: false,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus: (playerId) => injuries.snapshotInjury(playerId).status,
    teamName: teams.teamLabel,
  })
  assert(rows.some((row) => row.player.id === robinson.id), 'Rankings search should return Brian Robinson Jr.')

  const positions = new Set(players.PLAYERS.map((player) => player.pos))
  for (const pos of ['QB', 'RB', 'WR', 'TE', 'K', 'DST']) {
    assert(positions.has(pos), `Pool should include ${pos}`)
  }
  assert(players.PLAYERS.filter((player) => player.pos === 'DST').length === 32, 'All 32 D/ST units should remain')

  console.log(`player-pool-check: ${players.PLAYERS.length} players, Brian Robinson Jr. ATL vs TB`)
} finally {
  await server.close()
}
