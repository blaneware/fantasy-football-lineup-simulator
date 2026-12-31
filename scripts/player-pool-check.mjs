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
  const catalog = await server.ssrLoadModule('/src/lib/playerCatalog.ts')
  const teams = await server.ssrLoadModule('/src/data/teams.ts')
  const schedule = await server.ssrLoadModule('/src/data/schedule.ts')
  const snapshot = await server.ssrLoadModule('/src/data/injuries.ts')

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
  const week17 = matchup.matchupSummary(projections.projectPlayer(robinson, 17, ppr))
  assert(week17.opponent === 'NO' && week17.home === true, `Brian Robinson Jr. Week 17 should be vs NO, got ${week17.label}`)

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

  const kyle = players.PLAYERS.find((player) => player.name === 'Kyle Williams' && player.team === 'NE' && player.pos === 'WR')
  assert(kyle, 'Kyle Williams NE WR should be in the bundled pool')
  const lamar = snapshot.INJURY_SNAPSHOT['lamar-jackson-bal']
  assert(lamar?.status === 'IR', 'Lamar Jackson snapshot status should stay IR')
  assert(!/questionable/i.test(lamar?.note ?? ''), `Lamar Jackson IR note should not say questionable, got ${lamar?.note}`)
  assert(!snapshot.INJURY_SNAPSHOT['tyler-goodson-dal'], 'Tyler Goodson should be active in the Week 17 snapshot')
  assert(!snapshot.INJURY_SNAPSHOT['kaleb-johnson-gb'], 'Week 16 coach-decision inactives should clear for Week 17')
  assert(snapshot.INJURY_SNAPSHOT['ceedee-lamb-dal']?.status === 'Q', 'CeeDee Lamb should be questionable after the Week 16 concussion')
  assert(snapshot.INJURY_SNAPSHOT['isaac-guerendo-sf']?.status === 'PUP', 'Isaac Guerendo should stay on PUP')
  const willis = players.PLAYERS.find((player) => player.name === 'Malik Willis' && player.team === 'MIA')
  const mccord = players.PLAYERS.find((player) => player.name === 'Kyle McCord' && player.team === 'MIA' && player.pos === 'QB')
  assert(willis, 'Malik Willis should stay in the pool')
  assert(mccord, 'Kyle McCord should be listed as the next Miami QB')
  assert(snapshot.INJURY_SNAPSHOT['malik-willis-mia']?.status === 'IR', 'Malik Willis should be IR for the rest of the season')
  assert(/remainder of the 2026 season/i.test(snapshot.INJURY_SNAPSHOT['malik-willis-mia']?.note ?? ''), 'Willis IR note should say he is out for the season')
  assert(injuries.isUnavailable(injuries.snapshotInjury(willis.id).status), 'Willis should be unavailable for Week 17/18 lineups')
  const puka = players.PLAYERS.find((player) => player.name === 'Puka Nacua')
  assert(puka, 'Puka Nacua should remain in the catalog')
  assert(injuries.snapshotInjury(puka.id).status === 'IR', 'Puka Nacua snapshot status should stay IR')
  assert(injuries.isPlayerUnavailable(puka.id), 'Puka Nacua should be unavailable while on IR')

  const staleWillisEspn = injuries.parseEspnInjuries({
    injuries: [{
      injuries: [{
        status: 'Questionable',
        date: '2026-12-28T17:50Z',
        shortComment: 'Willis is sore and Miami is discussing whether to shut him down.',
        athlete: {
          displayName: 'Malik Willis',
          position: { abbreviation: 'QB' },
          team: { abbreviation: 'MIA' },
        },
        details: { type: 'Groin' },
      }],
    }],
  })
  const staleWillisSleeper = injuries.parseSleeperInjuries({
    8161: {
      player_id: '8161',
      full_name: 'Malik Willis',
      team: 'MIA',
      position: 'QB',
      fantasy_positions: ['QB'],
      status: 'Active',
      injury_status: 'Questionable',
      injury_body_part: 'Groin',
    },
  })
  const mergedWillis = injuries.mergeLiveInjuries(staleWillisEspn, staleWillisSleeper)
  assert(injuries.injuryFor(willis.id, mergedWillis).status === 'IR', `Stale questionable tags should not clear Willis IR, got ${injuries.injuryFor(willis.id, mergedWillis).status}`)

  const espnKyle = injuries.parseEspnInjuries({
    injuries: [{
      injuries: [{
        status: 'Active',
        athlete: {
          displayName: 'Kyle Williams',
          position: { abbreviation: 'WR' },
          team: { abbreviation: 'NE' },
        },
      }],
    }],
  })
  const sleeperCollision = injuries.parseSleeperInjuries({
    94: {
      player_id: '94',
      full_name: 'Kyle Williams',
      team: null,
      position: 'DT',
      fantasy_positions: ['DL'],
      status: 'Injured Reserve',
      injury_status: 'IR',
    },
    12547: {
      player_id: '12547',
      full_name: 'Kyle Williams',
      team: 'NE',
      position: 'WR',
      fantasy_positions: ['WR'],
      status: 'Active',
      active: true,
    },
  })
  const mergedKyle = injuries.mergeLiveInjuries(espnKyle, sleeperCollision)
  assert(injuries.injuryFor(kyle.id, mergedKyle).status === 'ACT', 'Kyle Williams NE WR should stay ACT after Sleeper ID matching')

  const sleeperIrOverride = injuries.mergeLiveInjuries(espnKyle, injuries.parseSleeperInjuries({
    12547: {
      player_id: '12547',
      full_name: 'Kyle Williams',
      team: 'NE',
      position: 'WR',
      fantasy_positions: ['WR'],
      status: 'Injured Reserve',
      injury_status: 'IR',
    },
  }))
  assert(injuries.injuryFor(kyle.id, sleeperIrOverride).status === 'ACT', 'ESPN Active should beat a Sleeper IR flag for the matched player')

  const kyleRows = rankings.buildRankRows({
    week: 16,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: 'kyle williams',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus: (playerId) => injuries.injuryFor(playerId, mergedKyle).status,
    teamName: teams.teamLabel,
  })
  assert(kyleRows.some((row) => row.player.id === kyle.id), 'Rankings should still show Kyle Williams NE WR when Hide OUT / IR is on')

  assert(!catalog.isEligibleLiveAddition({
    full_name: 'Ben Roethlisberger',
    team: 'PIT',
    position: 'QB',
    status: 'Active',
    active: true,
    search_rank: 176,
    age: 39,
    years_exp: 18,
  }, { projectionPts: -0.4, projectionsAvailable: true }), 'Live sync must not add Ben Roethlisberger')
  assert(!catalog.isEligibleLiveAddition({
    full_name: 'Eric Ebron',
    team: 'PIT',
    position: 'TE',
    status: 'Inactive',
    active: true,
    search_rank: 215,
    age: 28,
    years_exp: 8,
  }, { projectionPts: 1.2, projectionsAvailable: true }), 'Live sync must not add Eric Ebron')
  assert(!catalog.isEligibleLiveAddition({
    full_name: 'Retired Example',
    team: 'PIT',
    position: 'WR',
    status: 'Inactive',
    active: false,
    search_rank: 180,
  }, { projectionPts: 4, projectionsAvailable: true }), 'Inactive players must not be added')

  const beforeLive = players.PLAYERS.length
  const liveSync = await catalog.syncPlayerCatalog()
  const liveInjuries = await injuries.refreshInjuries()
  assert(liveSync.source === 'live' || liveSync.source === 'snapshot' || liveSync.source === 'cache', 'Catalog sync should resolve')
  assert(!players.PLAYERS.some((player) => player.name === 'Ben Roethlisberger'), 'Live sync added Ben Roethlisberger')
  assert(!players.PLAYERS.some((player) => player.name === 'Eric Ebron'), 'Live sync added Eric Ebron')
  assert(players.PLAYERS.length <= beforeLive + 10, `Live sync grew the pool too far: ${beforeLive} -> ${players.PLAYERS.length}`)
  if (liveSync.source === 'live') {
    assert(injuries.injuryFor(kyle.id, liveInjuries).status === 'ACT', `Live sync tagged Kyle Williams as ${injuries.injuryFor(kyle.id, liveInjuries).status}`)
    assert(injuries.injuryFor(willis.id, liveInjuries).status === 'IR', `Live injury refresh should keep Malik Willis IR, got ${injuries.injuryFor(willis.id, liveInjuries).status}`)
    const liveKyleRows = rankings.buildRankRows({
      week: 16,
      scoring: ppr,
      horizon: 'week',
      filter: 'ALL',
      query: 'kyle williams',
      hideOutIr: true,
      sortKey: 'proj',
      sortDir: 'desc',
      injuryStatus: (playerId) => injuries.injuryFor(playerId, liveInjuries).status,
      teamName: teams.teamLabel,
    })
    assert(liveKyleRows.some((row) => row.player.id === kyle.id), 'Live Rankings search should return Kyle Williams NE WR')
  }

  console.log(`player-pool-check: ${players.PLAYERS.length} players, Brian Robinson Jr. ATL vs TB`)
} finally {
  await server.close()
}
