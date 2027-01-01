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
  const schedule = await server.ssrLoadModule('/src/data/schedule.ts')

  const ppr = scoring.presetSettings('ppr')
  schedule.clearLiveSchedule()

  const changed = await live.syncWeekProjections([17], { force: true })
  assert(changed || live.hasLiveWeekProjections(17), 'Week 17 consensus projections should load')
  assert(live.hasLiveWeekProjections(17), 'Week 17 live projection map should be populated')
  const feed = live.projectionFeedStatus(17)
  assert(feed.sources.includes('sleeper'), 'Sleeper/Rotowire should be in the Week 17 blend')
  assert(feed.sources.includes('espn'), 'ESPN should be in the Week 17 blend')
  assert(feed.weights.sleeper === 0.5 && feed.weights.espn === 0.5, 'Blend weights should stay equal after the accuracy backtest')

  const etienne = players.PLAYERS.find((player) => player.name === 'Travis Etienne' && player.team === 'NO')
  const waddle = players.PLAYERS.find((player) => player.name === 'Jaylen Waddle')
  const puka = players.PLAYERS.find((player) => player.name === 'Puka Nacua')
  const chase = players.PLAYERS.find((player) => player.name === "Ja'Marr Chase")
  assert(etienne && waddle && puka && chase, 'Expected ranking fixtures in the pool')

  const etienneLine = live.weekStatLine(etienne.id, 17)
  const waddleLine = live.weekStatLine(waddle.id, 17)
  assert(etienneLine, 'Travis Etienne should have a Week 17 live stat line')
  assert(waddleLine, 'Jaylen Waddle should have a Week 17 live stat line')
  const pukaLine = live.weekStatLine(puka.id, 17)
  assert(!pukaLine || Object.values(pukaLine).every((value) => value === 0), 'Puka Nacua should not have a startable Week 17 live projection while on IR')
  assert(injuries.isPlayerUnavailable(puka.id), 'Puka Nacua should be unavailable while on IR')

  const etienneProj = projections.projectPlayer(etienne, 17, ppr)
  const waddleProj = projections.projectPlayer(waddle, 17, ppr)
  const chaseProj = projections.projectPlayer(chase, 17, ppr)
  const pukaProj = projections.projectPlayer(puka, 17, ppr)

  assert(etienneProj.points > 6 && etienneProj.points < 14, `Etienne Week 17 projection should follow the live feed, got ${etienneProj.points}`)
  assert(waddleProj.points > 6 && waddleProj.points < 14, `Waddle Week 17 projection should follow the live feed, got ${waddleProj.points}`)
  assert(chaseProj.points > etienneProj.points, 'Ja\'Marr Chase should rank above Travis Etienne on Week 17 live projections')
  assert(chaseProj.points > waddleProj.points, 'Ja\'Marr Chase should rank above Jaylen Waddle on Week 17 live projections')
  assert(pukaProj.points === 0, 'Puka Nacua should project 0 while IR')
  assert(injuries.snapshotInjury(puka.id).status === 'IR', 'Puka should remain tagged IR')

  const rows = rankings.buildRankRows({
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
  assert(!rows.some((row) => row.player.id === puka.id), 'Puka Nacua should be absent from Week 17 projected rankings')
  const etienneRow = rows.find((row) => row.player.id === etienne.id)
  const waddleRow = rows.find((row) => row.player.id === waddle.id)
  assert(etienneRow && etienneRow.rank > 40, `Etienne should not sit near the top of Week 17 rankings, got rank ${etienneRow?.rank}`)
  assert(waddleRow && waddleRow.rank > 40, `Waddle should not sit near the top of Week 17 rankings, got rank ${waddleRow?.rank}`)

  const updatedAt = live.liveProjectionUpdatedAt(17)
  assert(updatedAt && updatedAt > Date.parse('2026-12-29T00:00:00.000Z'), `Live projections should be current, got ${updatedAt}`)

  console.log(
    `live-projections-check: ok; Etienne ${etienneProj.points.toFixed(2)} rank ${etienneRow.rank}; ` +
      `Waddle ${waddleProj.points.toFixed(2)} rank ${waddleRow.rank}; source updated ${new Date(updatedAt).toISOString()}`,
  )
} finally {
  await server.close()
}
