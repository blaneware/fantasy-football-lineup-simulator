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
  assert(snapshot.INJURY_SNAPSHOT['tyler-goodson-dal']?.status === 'Q', 'Tyler Goodson should be Questionable in the Week 17 snapshot')
  assert(!snapshot.INJURY_SNAPSHOT['kaleb-johnson-gb'], 'Week 16 coach-decision inactives should clear for Week 17')
  assert(snapshot.INJURY_SNAPSHOT['ceedee-lamb-dal']?.status === 'Q', 'CeeDee Lamb should be questionable after the Week 16 concussion')
  assert(snapshot.INJURY_SNAPSHOT['isaac-guerendo-sf']?.status === 'PUP', 'Isaac Guerendo should stay on PUP')
  assert(snapshot.INJURY_SNAPSHOT['christian-mccaffrey-sf']?.status === 'D', 'Christian McCaffrey should be Doubtful for Week 17')
  assert(snapshot.INJURY_SNAPSHOT['xavier-worthy-kc']?.status === 'O', 'Xavier Worthy should be Out for Week 17')
  assert(snapshot.INJURY_SNAPSHOT['brian-thomas-jr-jax']?.status === 'O', 'Brian Thomas Jr. should be Out for Week 17')
  assert(snapshot.INJURY_SNAPSHOT['tyler-shough-no']?.status === 'IR', 'Tyler Shough should be IR for Week 17')
  assert(snapshot.INJURY_SNAPSHOT['saquon-barkley-phi']?.status === 'IR', 'Saquon Barkley should stay IR')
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

  const bateman = players.PLAYERS.find((player) => player.name === 'Rashod Bateman')
  const heath = players.PLAYERS.find((player) => player.name === 'Malik Heath')
  const bijan = players.PLAYERS.find((player) => player.name === 'Bijan Robinson')
  const chaseBrown = players.PLAYERS.find((player) => player.name === 'Chase Brown')
  const london = players.PLAYERS.find((player) => player.name === 'Drake London')
  const charbonnet = players.PLAYERS.find((player) => player.name === 'Zach Charbonnet')
  const monangai = players.PLAYERS.find((player) => player.name === 'Kyle Monangai')
  const barkley = players.PLAYERS.find((player) => player.name === 'Saquon Barkley')
  const spears = players.PLAYERS.find((player) => player.name === 'Tyjae Spears')
  const hurts = players.PLAYERS.find((player) => player.name === 'Jalen Hurts')
  const antonio = players.PLAYERS.find((player) => player.name === 'Antonio Williams' && player.pos === 'WR')
  const lamb = players.PLAYERS.find((player) => player.name === 'CeeDee Lamb')
  assert(bateman && heath && bijan && chaseBrown && london && charbonnet && monangai, 'Fixture players should be in the pool')
  assert(barkley && spears && hurts && antonio && lamb, 'IR and team-check players should be in the pool')

  const batemanNa = injuries.mergeLiveInjuries(null, injuries.parseSleeperInjuries({
    7571: {
      player_id: '7571',
      full_name: 'Rashod Bateman',
      team: 'BAL',
      position: 'WR',
      fantasy_positions: ['WR'],
      status: 'Active',
      active: true,
      injury_status: 'NA',
      injury_body_part: 'Personal',
    },
  }))
  assert(injuries.injuryFor(bateman.id, batemanNa).status === 'EXEMPT', `Bateman NA should map to Exempt, got ${injuries.injuryFor(bateman.id, batemanNa).status}`)
  assert(injuries.isUnavailable(injuries.injuryFor(bateman.id, batemanNa).status), 'Bateman should be unavailable when Sleeper lists NA')
  const espnExempt = injuries.mergeLiveInjuries(injuries.parseEspnInjuries({
    injuries: [{
      injuries: [{
        status: "Commissioner's Exempt",
        athlete: {
          displayName: 'Rashod Bateman',
          position: { abbreviation: 'WR' },
          team: { abbreviation: 'BAL' },
        },
      }],
    }],
  }), null)
  assert(injuries.injuryFor(bateman.id, espnExempt).status === 'EXEMPT', 'ESPN Commissioner\'s Exempt should map to Exempt')
  const hiddenExempt = rankings.buildRankRows({
    week: 17,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: 'rashod bateman',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus: (playerId) => injuries.injuryFor(playerId, batemanNa).status,
    teamName: teams.teamLabel,
  })
  assert(!hiddenExempt.some((row) => row.player.id === bateman.id), 'Exempt players should stay off default rankings')

  const heathTeamBefore = heath.team
  catalog.applySleeperRoster({
    11210: {
      player_id: '11210',
      full_name: 'Malik Heath',
      team: null,
      position: 'WR',
      fantasy_positions: ['WR'],
      status: 'Active',
      active: true,
    },
  })
  assert(heath.team === 'FA', `Released team:null player should show as FA, got ${heath.team}`)
  assert(catalog.isPlayerReleased(heath.id), 'team:null player should be marked released')
  assert(injuries.isPlayerUnavailable(heath.id), 'Released players should be unavailable like IR')
  assert(projections.projectPlayer(heath, 17, ppr).points === 0, 'Released players should have no projection')
  const hiddenReleased = rankings.buildRankRows({
    week: 17,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: '',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus: (playerId) => injuries.snapshotInjury(playerId).status,
    teamName: teams.teamLabel,
  })
  assert(!hiddenReleased.some((row) => row.player.id === heath.id), 'Released players should stay off default rankings')
  heath.team = heathTeamBefore

  const sleeperFallback = injuries.parseSleeperInjuries({
    9509: { player_id: '9509', full_name: 'Bijan Robinson', team: 'ATL', position: 'RB', fantasy_positions: ['RB'], status: 'Active', active: true, injury_status: null },
    9224: { player_id: '9224', full_name: 'Chase Brown', team: 'CIN', position: 'RB', fantasy_positions: ['RB'], status: 'Active', active: true, injury_status: null },
    8112: { player_id: '8112', full_name: 'Drake London', team: 'ATL', position: 'WR', fantasy_positions: ['WR'], status: 'Active', active: true, injury_status: 'Questionable', injury_body_part: 'Concussion' },
    9753: { player_id: '9753', full_name: 'Zach Charbonnet', team: 'SEA', position: 'RB', fantasy_positions: ['RB'], status: 'Active', active: true, injury_status: 'Questionable', injury_body_part: 'Concussion' },
    12534: { player_id: '12534', full_name: 'Kyle Monangai', team: 'CHI', position: 'RB', fantasy_positions: ['RB'], status: 'Active', active: true, injury_status: 'Out', injury_body_part: 'Knee' },
    4866: { player_id: '4866', full_name: 'Saquon Barkley', team: 'PHI', position: 'RB', fantasy_positions: ['RB'], status: 'Inactive', active: true, injury_status: 'IR' },
    9493: { player_id: '9493', full_name: 'Puka Nacua', team: 'LAR', position: 'WR', fantasy_positions: ['WR'], status: 'Inactive', active: true, injury_status: 'IR' },
    9508: { player_id: '9508', full_name: 'Tyjae Spears', team: 'TEN', position: 'RB', fantasy_positions: ['RB'], status: 'Inactive', active: true, injury_status: 'IR' },
    6904: { player_id: '6904', full_name: 'Jalen Hurts', team: 'PHI', position: 'QB', fantasy_positions: ['QB'], status: 'Inactive', active: true, injury_status: 'IR' },
    8161: { player_id: '8161', full_name: 'Malik Willis', team: 'MIA', position: 'QB', fantasy_positions: ['QB'], status: 'Inactive', active: true, injury_status: 'Questionable' },
    13301: { player_id: '13301', full_name: 'Antonio Williams', team: 'WAS', position: 'WR', fantasy_positions: ['WR'], status: 'Active', active: true },
    6786: { player_id: '6786', full_name: 'CeeDee Lamb', team: 'DAL', position: 'WR', fantasy_positions: ['WR'], status: 'Active', active: true, injury_status: 'Questionable' },
  })
  const espnDown = injuries.mergeLiveInjuries(null, sleeperFallback)
  assert(injuries.injuryFor(bijan.id, espnDown).status === 'ACT', `Bijan should be ACT from Sleeper when ESPN is down, got ${injuries.injuryFor(bijan.id, espnDown).status}`)
  assert(injuries.injuryFor(chaseBrown.id, espnDown).status === 'ACT', `Chase Brown should be ACT from Sleeper when ESPN is down, got ${injuries.injuryFor(chaseBrown.id, espnDown).status}`)
  assert(injuries.injuryFor(london.id, espnDown).status === 'Q', `Drake London should be Q from Sleeper when ESPN is down, got ${injuries.injuryFor(london.id, espnDown).status}`)
  assert(injuries.injuryFor(charbonnet.id, espnDown).status === 'Q', `Zach Charbonnet should be Q from Sleeper when ESPN is down, got ${injuries.injuryFor(charbonnet.id, espnDown).status}`)
  assert(injuries.injuryFor(monangai.id, espnDown).status === 'O', `Kyle Monangai should be O from Sleeper when ESPN is down, got ${injuries.injuryFor(monangai.id, espnDown).status}`)
  assert(injuries.injuryFor(barkley.id, espnDown).status === 'IR', 'Saquon Barkley should stay IR when ESPN is down')
  assert(injuries.injuryFor(puka.id, espnDown).status === 'IR', 'Puka Nacua should stay IR when ESPN is down')
  assert(injuries.injuryFor(spears.id, espnDown).status === 'IR', 'Tyjae Spears should stay IR when ESPN is down')
  assert(injuries.injuryFor(hurts.id, espnDown).status === 'IR', 'Jalen Hurts should stay IR when ESPN is down')
  assert(injuries.injuryFor(willis.id, espnDown).status === 'IR', 'Malik Willis should stay IR even with a stale Sleeper Q tag')
  const snapshotOnly = injuries.mergeLiveInjuries(null, null)
  const cmc = players.PLAYERS.find((player) => player.name === 'Christian McCaffrey')
  assert(cmc, 'Christian McCaffrey should stay in the pool')
  assert(injuries.injuryFor(cmc.id, snapshotOnly).status === 'D', 'Snapshot should still apply when both ESPN and Sleeper fail')

  catalog.applySleeperRoster({
    13301: { player_id: '13301', full_name: 'Antonio Williams', team: 'WAS', position: 'WR', fantasy_positions: ['WR'], status: 'Active', active: true },
    6786: { player_id: '6786', full_name: 'CeeDee Lamb', team: 'DAL', position: 'WR', fantasy_positions: ['WR'], status: 'Active', active: true },
  })
  assert(antonio.team === 'WAS', `Antonio Williams should stay WAS, got ${antonio.team}`)
  assert(lamb.team === 'DAL', `CeeDee Lamb should stay DAL, got ${lamb.team}`)

  const beforeLive = players.PLAYERS.length
  const liveSync = await catalog.syncPlayerCatalog()
  const liveInjuries = await injuries.refreshInjuries()
  assert(liveSync.source === 'live' || liveSync.source === 'snapshot' || liveSync.source === 'cache', 'Catalog sync should resolve')
  assert(!players.PLAYERS.some((player) => player.name === 'Ben Roethlisberger'), 'Live sync added Ben Roethlisberger')
  assert(!players.PLAYERS.some((player) => player.name === 'Eric Ebron'), 'Live sync added Eric Ebron')
  assert(players.PLAYERS.length <= beforeLive + 10, `Live sync grew the pool too far: ${beforeLive} -> ${players.PLAYERS.length}`)
  if (liveSync.source === 'live') {
    assert(injuries.injuryFor(kyle.id, liveInjuries).status === 'Q', `Live sync tagged Kyle Williams as ${injuries.injuryFor(kyle.id, liveInjuries).status}`)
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
    const liveCatalog = await catalog.loadSleeperCatalog()
    const photos = await server.ssrLoadModule('/src/data/playerPhotos.ts')
    for (const player of players.PLAYERS) {
      if (player.pos === 'DST') continue
      const sleeperId = photos.PLAYER_PHOTOS[player.id]?.sleeperId
      if (!sleeperId) continue
      const remote = liveCatalog[sleeperId]
      if (!remote) continue
      if (remote.team == null || remote.active === false) {
        assert(player.team === 'FA', `${player.name} should be FA after release, got ${player.team}`)
        assert(catalog.isPlayerReleased(player.id), `${player.name} should be marked released`)
      } else {
        const remoteTeam = remote.team === 'WSH' ? 'WAS' : remote.team === 'JAC' ? 'JAX' : remote.team === 'LA' ? 'LAR' : remote.team
        assert(player.team === remoteTeam, `${player.name} team ${player.team} should match Sleeper ${remoteTeam}`)
      }
    }
    assert(antonio.team === 'WAS', `Live Antonio Williams should be WAS, got ${antonio.team}`)
    assert(lamb.team === 'DAL', `Live CeeDee Lamb should be DAL, got ${lamb.team}`)
    if (bateman) {
      const liveBateman = injuries.injuryFor(bateman.id, liveInjuries).status
      assert(liveBateman === 'EXEMPT' || injuries.isUnavailable(liveBateman), `Live Bateman should be Exempt/unavailable, got ${liveBateman}`)
    }
    if (heath) {
      assert(heath.team === 'FA' || catalog.isPlayerReleased(heath.id), `Live Malik Heath should be FA/released, got ${heath.team}`)
    }
  }

  console.log(`player-pool-check: ${players.PLAYERS.length} players, Brian Robinson Jr. ATL vs TB`)
} finally {
  await server.close()
}
