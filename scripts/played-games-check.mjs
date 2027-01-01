import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const nfl = await server.ssrLoadModule('/src/lib/nflSchedule.ts')
  const schedule = await server.ssrLoadModule('/src/data/schedule.ts')
  const actuals = await server.ssrLoadModule('/src/lib/liveActuals.ts')
  const live = await server.ssrLoadModule('/src/lib/liveProjections.ts')
  const projections = await server.ssrLoadModule('/src/lib/projections.ts')
  const scoring = await server.ssrLoadModule('/src/lib/scoring.ts')
  const players = await server.ssrLoadModule('/src/data/players.ts')
  const rankings = await server.ssrLoadModule('/src/lib/rankings.ts')
  const injuries = await server.ssrLoadModule('/src/lib/injuries.ts')
  const teams = await server.ssrLoadModule('/src/data/teams.ts')
  const catalog = await server.ssrLoadModule('/src/lib/playerCatalog.ts')
  const matchup = await server.ssrLoadModule('/src/lib/matchup.ts')

  const parsed = nfl.parseEspnScoreboard({
    week: { number: 17 },
    season: { type: 2, year: 2026 },
    events: [{
      date: '2027-01-01T01:15:00.000Z',
      competitions: [{
        date: '2027-01-01T01:15:00.000Z',
        status: { type: { completed: true, state: 'post', shortDetail: 'Final/OT' } },
        competitors: [
          { homeAway: 'home', score: '37', team: { abbreviation: 'CIN' } },
          { homeAway: 'away', score: '30', team: { abbreviation: 'BAL' } },
        ],
      }],
    }],
  }, 17)
  assert(parsed?.games[0]?.completed === true, 'TNF parser should mark the finished game complete')
  assert(parsed?.games[0]?.homeScore === 37 && parsed?.games[0]?.awayScore === 30, 'TNF parser should keep the 37-30 score')
  assert(nfl.formatKickoffCst('2027-01-01T01:15:00.000Z') === 'Thu 7:15 PM CST', `TNF kickoff should render in CST, got ${nfl.formatKickoffCst('2027-01-01T01:15:00.000Z')}`)
  assert(nfl.formatKickoffCst('2027-01-02T21:30:00.000Z') === 'Sat 3:30 PM CST', `Saturday kickoff should render in CST, got ${nfl.formatKickoffCst('2027-01-02T21:30:00.000Z')}`)
  const fallbackBoard = await fetch(`${nfl.ESPN_SCOREBOARD_FALLBACK}?seasontype=2&week=17&dates=2026`).then((response) => {
    if (!response.ok) throw new Error(`ESPN fallback scoreboard failed (${response.status})`)
    return response.json()
  })
  const fallbackParsed = nfl.parseEspnScoreboard(fallbackBoard, 17)
  const tnf = fallbackParsed?.games.find((game) => game.away === 'BAL' && game.home === 'CIN')
  assert(tnf?.completed === true, 'Fallback ESPN scoreboard should mark BAL @ CIN complete')
  assert(tnf?.homeScore === 37 && tnf?.awayScore === 30, `Fallback ESPN scoreboard should keep 37-30, got ${tnf?.homeScore}-${tnf?.awayScore}`)

  const ppr = scoring.presetSettings('ppr')
  schedule.clearLiveSchedule()
  const sync = await nfl.syncLiveNflSchedule()
  assert(sync.currentWeek === 17, `Hub week should stay 17, got ${sync.currentWeek}`)
  assert(nfl.isTeamGameComplete('CIN', 17) && nfl.isTeamGameComplete('BAL', 17), 'BAL and CIN Week 17 games should be complete')
  assert(!nfl.isTeamGameComplete('SF', 17), 'SF should not be marked played before Sunday')

  await catalog.syncPlayerCatalog()
  await live.syncWeekProjections([17], { force: true })
  await actuals.syncWeekActuals([17], { force: true })

  const chase = players.PLAYERS.find((player) => player.name === "Ja'Marr Chase")
  const burrow = players.PLAYERS.find((player) => player.name === 'Joe Burrow')
  const henry = players.PLAYERS.find((player) => player.name === 'Derrick Henry')
  const etienne = players.PLAYERS.find((player) => player.name === 'Travis Etienne')
  const gibbs = players.PLAYERS.find((player) => player.name === 'Jahmyr Gibbs')
  assert(chase && burrow && henry && etienne && gibbs, 'Expected TNF and remaining-game fixtures')
  assert(etienne.team === 'NO', `Travis Etienne should be on NO, got ${etienne.team}`)

  const chaseProj = projections.projectPlayer(chase, 17, ppr)
  const burrowProj = projections.projectPlayer(burrow, 17, ppr)
  const henryProj = projections.projectPlayer(henry, 17, ppr)
  const gibbsProj = projections.projectPlayer(gibbs, 17, ppr)
  assert(chaseProj.played && chaseProj.actual, 'Chase should show Week 17 actuals after TNF')
  assert(chaseProj.points > 40 && chaseProj.points < 55, `Chase actual PPR should follow the TNF box, got ${chaseProj.points}`)
  assert(burrowProj.played && burrowProj.points > 28, `Burrow actual PPR should follow the TNF box, got ${burrowProj.points}`)
  assert(henryProj.played && henryProj.points > 20, `Henry actual PPR should follow the TNF box, got ${henryProj.points}`)
  assert(!gibbsProj.played && gibbsProj.points > 15, 'Unplayed Sunday players should keep a startable projection')
  assert(/Final/.test(chaseProj.gameLabel ?? ''), `Played matchup should say Final, got ${chaseProj.gameLabel}`)
  assert(/CST/.test(gibbsProj.gameLabel ?? ''), `Unplayed matchup should show CST kickoff, got ${gibbsProj.gameLabel}`)
  assert(matchup.matchupLabel(chaseProj).includes('Final'), 'Matchup label should include the final score')

  const hidden = rankings.buildRankRows({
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
  assert(!hidden.some((row) => row.player.id === chase.id), 'Default Week 17 rankings should hide played TNF players')
  assert(!hidden.some((row) => row.player.team === 'BAL' || row.player.team === 'CIN'), 'Default Week 17 rankings should hide BAL/CIN after TNF')
  const searched = rankings.buildRankRows({
    week: 17,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: "ja'marr chase",
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus: (playerId) => injuries.snapshotInjury(playerId).status,
    teamName: teams.teamLabel,
  })
  assert(searched.some((row) => row.player.id === chase.id && row.weekly.actual), 'Searching Chase should still show his TNF actual')

  console.log(
    `played-games-check: ok; Chase ${chaseProj.points.toFixed(1)} ${chaseProj.gameLabel}; ` +
      `Burrow ${burrowProj.points.toFixed(1)}; Gibbs ${gibbsProj.points.toFixed(2)} ${gibbsProj.gameLabel}`,
  )
} finally {
  await server.close()
}
