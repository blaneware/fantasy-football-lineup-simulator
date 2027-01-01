import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const live = await server.ssrLoadModule('/src/lib/liveProjections.ts')
  const projections = await server.ssrLoadModule('/src/lib/projections.ts')
  const scoring = await server.ssrLoadModule('/src/lib/scoring.ts')
  const players = await server.ssrLoadModule('/src/data/players.ts')
  const injuries = await server.ssrLoadModule('/src/lib/injuries.ts')
  const rankings = await server.ssrLoadModule('/src/lib/rankings.ts')
  const teams = await server.ssrLoadModule('/src/data/teams.ts')
  const catalog = await server.ssrLoadModule('/src/lib/playerCatalog.ts')
  const schedule = await server.ssrLoadModule('/src/data/schedule.ts')
  const statusAdjust = await server.ssrLoadModule('/src/lib/statusAdjust.ts')
  const nfl = await server.ssrLoadModule('/src/lib/nflSchedule.ts')

  const ppr = scoring.presetSettings('ppr')
  schedule.clearLiveSchedule()
  await catalog.syncPlayerCatalog()
  const liveInjuries = await injuries.refreshInjuries({ force: true })
  await live.syncWeekProjections([17], { force: true })

  const week = nfl.hubCurrentWeek()
  assert(week === 17, `Status adjustments are Week 17 checks, hub week is ${week}`)

  const byName = (name) => players.PLAYERS.find((player) => player.name === name)
  const cmc = byName('Christian McCaffrey')
  const kaelon = byName('Kaelon Black')
  const guerendo = byName('Isaac Guerendo')
  const lamb = byName('CeeDee Lamb')
  const gibbs = byName('Jahmyr Gibbs')
  const worthy = byName('Xavier Worthy')
  const btj = byName('Brian Thomas Jr.')
  const barkley = byName('Saquon Barkley')
  const shough = byName('Tyler Shough')
  const rattler = byName('Spencer Rattler')
  const lamar = byName('Lamar Jackson')
  const brissett = byName('Jacoby Brissett')
  assert(cmc && kaelon && guerendo && lamb && gibbs && worthy && btj && barkley && shough && rattler && lamar && brissett, 'Expected Week 17 fixtures')

  assert(injuries.injuryFor(cmc.id, liveInjuries).status === 'D', 'CMC should be Doubtful')
  assert(injuries.injuryFor(lamb.id, liveInjuries).status === 'Q', 'CeeDee Lamb should be Questionable')
  assert(injuries.injuryFor(gibbs.id, liveInjuries).status === 'Q', 'Jahmyr Gibbs should be Questionable')
  assert(injuries.injuryFor(worthy.id, liveInjuries).status === 'O', 'Xavier Worthy should be Out')
  assert(injuries.injuryFor(btj.id, liveInjuries).status === 'O', 'Brian Thomas Jr. should be Out')
  assert(injuries.injuryFor(barkley.id, liveInjuries).status === 'IR', 'Saquon Barkley should be IR')
  assert(injuries.injuryFor(shough.id, liveInjuries).status === 'IR', 'Tyler Shough should be IR')
  assert(injuries.injuryFor(lamar.id, liveInjuries).status === 'IR', 'Lamar Jackson should be IR')
  assert(injuries.injuryFor(guerendo.id, liveInjuries).status === 'PUP' || injuries.injuryFor(guerendo.id, liveInjuries).status === 'O', 'Guerendo should be unavailable')
  assert(injuries.injuryFor(kaelon.id, liveInjuries).status === 'ACT', 'Kaelon Black should be active')
  assert(injuries.injuryFor(rattler.id, liveInjuries).status === 'ACT', 'Spencer Rattler should be active')
  assert(injuries.injuryFor(brissett.id, liveInjuries).status === 'ACT', 'Jacoby Brissett should be active')

  const cmcProj = projections.projectPlayer(cmc, 17, ppr)
  const kaelonProj = projections.projectPlayer(kaelon, 17, ppr)
  const lambProj = projections.projectPlayer(lamb, 17, ppr)
  const gibbsProj = projections.projectPlayer(gibbs, 17, ppr)
  const worthyProj = projections.projectPlayer(worthy, 17, ppr)
  const btjProj = projections.projectPlayer(btj, 17, ppr)
  const barkleyProj = projections.projectPlayer(barkley, 17, ppr)
  const shoughProj = projections.projectPlayer(shough, 17, ppr)
  const lamarProj = projections.projectPlayer(lamar, 17, ppr)
  const rattlerProj = projections.projectPlayer(rattler, 17, ppr)
  const brissettProj = projections.projectPlayer(brissett, 17, ppr)

  assert(worthyProj.points === 0 && btjProj.points === 0 && barkleyProj.points === 0, 'OUT/IR players should project 0')
  assert(shoughProj.points === 0 && lamarProj.points === 0, 'IR quarterbacks should project 0')
  assert(cmcProj.points < 8, `CMC Doubtful projection should be heavily reduced, got ${cmcProj.points}`)
  assert(kaelonProj.points > cmcProj.points, `Kaelon Black should outproject Doubtful CMC, Kaelon ${kaelonProj.points} CMC ${cmcProj.points}`)
  assert(kaelonProj.points > 12, `Kaelon Black should rise into a lead-back range, got ${kaelonProj.points}`)
  assert(lambProj.points > 12 && lambProj.points < 19, `Lamb Questionable projection should be modestly discounted, got ${lambProj.points}`)
  assert(gibbsProj.points > 18, `Gibbs Questionable projection should stay startable, got ${gibbsProj.points}`)
  assert(rattlerProj.points > 10, `Rattler should remain a startable Saints QB, got ${rattlerProj.points}`)
  assert(brissettProj.points > 10, `Brissett should remain a startable Ravens QB, got ${brissettProj.points}`)
  assert(statusAdjust.STATUS_PROJECTION_FACTOR.Q === 0.88, 'Questionable factor should stay modest')
  assert(statusAdjust.STATUS_PROJECTION_FACTOR.D === 0.22, 'Doubtful factor should stay heavy')

  const hidden = rankings.buildRankRows({
    week: 17,
    scoring: ppr,
    horizon: 'week',
    filter: 'ALL',
    query: '',
    hideOutIr: true,
    sortKey: 'proj',
    sortDir: 'desc',
    injuryStatus: (playerId) => injuries.injuryFor(playerId, liveInjuries).status,
    teamName: teams.teamLabel,
  })
  assert(!hidden.some((row) => row.player.id === worthy.id), 'Worthy should be hidden from default rankings')
  assert(!hidden.some((row) => row.player.id === barkley.id), 'Barkley should be hidden from default rankings')
  assert(!hidden.some((row) => row.player.id === shough.id), 'Shough should be hidden from default rankings')
  const cmcRow = hidden.find((row) => row.player.id === cmc.id)
  const kaelonRow = hidden.find((row) => row.player.id === kaelon.id)
  assert(cmcRow && kaelonRow, 'CMC and Kaelon Black should remain on the Week 17 board')
  assert(kaelonRow.rank < cmcRow.rank, `Kaelon Black rank ${kaelonRow.rank} should beat Doubtful CMC rank ${cmcRow.rank}`)
  assert(cmcRow.rank > 20, `Doubtful CMC should fall out of the top 20, got ${cmcRow.rank}`)

  console.log(
    `status-adjust-check: ok; CMC ${cmcProj.points.toFixed(2)} rank ${cmcRow.rank}; ` +
      `Kaelon ${kaelonProj.points.toFixed(2)} rank ${kaelonRow.rank}; Lamb ${lambProj.points.toFixed(2)}; Gibbs ${gibbsProj.points.toFixed(2)}`,
  )
} finally {
  await server.close()
}
