import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const persist = await server.ssrLoadModule('/src/lib/persist.ts')
  const projectionsLib = await server.ssrLoadModule('/src/lib/projections.ts')
  const scoring = await server.ssrLoadModule('/src/lib/scoring.ts')
  const compare = await server.ssrLoadModule('/src/lib/playerCompare.ts')
  const matchup = await server.ssrLoadModule('/src/lib/matchup.ts')
  const defense = await server.ssrLoadModule('/src/data/defense.ts')
  const players = await server.ssrLoadModule('/src/data/players.ts')

  assert(persist.DEFAULT_WEEK === 16, `Default week should be 16, got ${persist.DEFAULT_WEEK}`)

  const ppr = scoring.presetSettings('ppr')
  const half = scoring.presetSettings('half')
  const standard = scoring.presetSettings('standard')
  const week16 = projectionsLib.projectPool(16, ppr)
  const week5 = projectionsLib.projectPool(5, ppr)
  const week16Half = projectionsLib.projectPool(16, half)
  const week16Std = projectionsLib.projectPool(16, standard)

  const allen = players.PLAYERS.find((player) => player.name === 'Josh Allen')
  const chase = players.PLAYERS.find((player) => player.name === "Ja'Marr Chase")
  const gibbs = players.PLAYERS.find((player) => player.name === 'Jahmyr Gibbs')
  const kelce = players.PLAYERS.find((player) => player.name === 'Travis Kelce')
  assert(allen && chase && gibbs && kelce, 'Expected fixture players in the pool')

  const missing = compare.runPlayerCompare([allen.id, 'not-a-player'], week16)
  assert(!missing.ok, 'Missing players should be rejected')

  const duplicate = compare.runPlayerCompare([allen.id, allen.id], week16)
  assert(!duplicate.ok, 'Duplicate players should be rejected')

  const tooFew = compare.runPlayerCompare([allen.id], week16)
  assert(!tooFew.ok, 'A single player should be rejected')

  const tooMany = compare.runPlayerCompare([allen.id, chase.id, gibbs.id, kelce.id, allen.id], week16)
  assert(!tooMany.ok, 'More than 4 players should be rejected')

  function assertRanked(result, expectedCount, label) {
    assert(result.ok, `${label} failed: ${result.error ?? 'unknown error'}`)
    assert(result.rows.length === expectedCount, `${label} should rank ${expectedCount} players`)
    assert(result.week === 16, `${label} should keep Week 16`)
    for (let i = 1; i < result.rows.length; i += 1) {
      assert(result.rows[i - 1].avg >= result.rows[i].avg, `${label} is not sorted by average points`)
      assert(result.rows[i].rank === i + 1, `${label} rank badges are out of order`)
    }
    const winSum = result.rows.reduce((sum, row) => sum + row.firstPlaceRate, 0)
    assert(Math.abs(winSum - 1) < 0.001, `${label} #1 Finish % summed to ${winSum}`)
    for (const row of result.rows) {
      assert(row.floor <= row.median && row.median <= row.ceiling, `${label} floor/median/ceiling out of order for ${row.playerId}`)
    }
  }

  const two = compare.runPlayerCompare([allen.id, chase.id], week16, 10000, 2026)
  assertRanked(two, 2, '2-player compare')

  const three = compare.runPlayerCompare([allen.id, chase.id, gibbs.id], week16, 10000, 2026)
  assertRanked(three, 3, '3-player compare')

  const started = performance.now()
  const four = compare.runPlayerCompare([allen.id, chase.id, gibbs.id, kelce.id], week16, 10000, 2026)
  const elapsed = performance.now() - started
  assertRanked(four, 4, '4-player compare')
  assert(elapsed < 100, `4-player 10,000-sim compare took ${elapsed.toFixed(1)}ms`)

  const week5Result = compare.runPlayerCompare([allen.id, chase.id], week5, 4000, 2026)
  assert(week5Result.ok && week5Result.week === 5, 'Compare should respect the selected week')
  const week16Allen = two.rows.find((row) => row.playerId === allen.id)
  const week5Allen = week5Result.rows.find((row) => row.playerId === allen.id)
  assert(week16Allen && week5Allen && week16Allen.avg !== week5Allen.avg, 'Week change should change simulated averages')

  const halfResult = compare.runPlayerCompare([chase.id, gibbs.id], week16Half, 4000, 7)
  const stdResult = compare.runPlayerCompare([chase.id, gibbs.id], week16Std, 4000, 7)
  assert(halfResult.ok && stdResult.ok, 'Scoring variants should simulate')
  const halfChase = halfResult.rows.find((row) => row.playerId === chase.id)
  const stdChase = stdResult.rows.find((row) => row.playerId === chase.id)
  assert(halfChase && stdChase && halfChase.avg !== stdChase.avg, 'Scoring format should change simulated averages')

  const unavailable = compare.runPlayerCompare([allen.id, chase.id], week16, 2000, 11, new Set([allen.id]))
  assert(unavailable.ok, 'Unavailable compare should still run')
  const allenOut = unavailable.rows.find((row) => row.playerId === allen.id)
  assert(allenOut && allenOut.avg === 0 && allenOut.rank === 2, 'Unavailable players should score 0 and rank last')

  assert(projectionsLib.matchupGrade(1) === 'Tough', 'Rank 1 should be Tough')
  assert(projectionsLib.matchupGrade(10) === 'Tough', 'Rank 10 should be Tough')
  assert(projectionsLib.matchupGrade(11) === 'Neutral', 'Rank 11 should be Neutral')
  assert(projectionsLib.matchupGrade(22) === 'Neutral', 'Rank 22 should be Neutral')
  assert(projectionsLib.matchupGrade(23) === 'Easy', 'Rank 23 should be Easy')
  assert(projectionsLib.matchupGrade(32) === 'Easy', 'Rank 32 should be Easy')
  assert(projectionsLib.matchupFactor(1) < projectionsLib.matchupFactor(32), 'Rank 1 must be tougher than rank 32')

  const week7 = projectionsLib.projectPool(7, ppr)
  const week15 = projectionsLib.projectPool(15, ppr)
  const allen16 = matchup.matchupSummary(week16.get(allen.id))
  const allen15 = matchup.matchupSummary(week15.get(allen.id))
  const allen7 = matchup.matchupSummary(week7.get(allen.id))
  const denQbRank = defense.ranksFor('DEN').QB
  const chiQbRank = defense.ranksFor('CHI').QB

  assert(allen16.opponent === 'DEN' && allen16.home === false, `Week 16 Allen should be @ DEN, got ${allen16.label}`)
  assert(allen16.oppRank === denQbRank, `Week 16 Allen rank should match DEN QB rank ${denQbRank}`)
  assert(allen16.label === `@ DEN · #${denQbRank} vs QB`, `Week 16 Allen label mismatch: ${allen16.label}`)
  assert(allen16.grade === projectionsLib.matchupGrade(denQbRank), 'Week 16 Allen grade should follow rank convention')
  assert(allen16.badgeClass === allen16.grade.toLowerCase(), 'Week 16 Allen badge class should match grade')

  assert(allen15.opponent === 'CHI' && allen15.home === true, `Week 15 Allen should be vs CHI, got ${allen15.label}`)
  assert(allen15.oppRank === chiQbRank, `Week 15 Allen rank should match CHI QB rank ${chiQbRank}`)
  assert(allen15.label === `vs CHI · #${chiQbRank} vs QB`, `Week 15 Allen label mismatch: ${allen15.label}`)
  assert(allen15.label !== allen16.label, 'Changing week should change the matchup label')

  assert(allen7.bye && allen7.label === 'BYE' && allen7.badgeClass === 'tough', 'Week 7 Allen should show BYE')
  assert(allen7.opponent == null && allen7.oppRank == null, 'Bye weeks should not invent an opponent or rank')

  console.log(`player compare checks passed in ${elapsed.toFixed(1)}ms for 4-player / 10,000 sims`)
} finally {
  await server.close()
}
