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
  const share = await server.ssrLoadModule('/src/lib/compareShare.ts')
  const statLine = await server.ssrLoadModule('/src/lib/statLine.ts')

  assert(typeof persist.defaultWeek === 'function', 'Default week should be resolved dynamically')
  const resolvedDefaultWeek = persist.defaultWeek()
  assert(resolvedDefaultWeek >= 1 && resolvedDefaultWeek <= 18, `Default week should be a live/fallback NFL week, got ${resolvedDefaultWeek}`)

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

  const twoStart = compare.compareVerdict([
    { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 12, ceiling: 28, firstPlaceRate: 0.63 },
    { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 11, ceiling: 26, firstPlaceRate: 0.37 },
  ], { a: 'Alpha', b: 'Beta' })
  const twoLean = compare.compareVerdict([
    { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 12, ceiling: 28, firstPlaceRate: 0.58 },
    { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 11, ceiling: 26, firstPlaceRate: 0.42 },
  ], { a: 'Alpha', b: 'Beta' })
  const twoClose = compare.compareVerdict([
    { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 12, ceiling: 28, firstPlaceRate: 0.52 },
    { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 11, ceiling: 26, firstPlaceRate: 0.48 },
  ], { a: 'Alpha', b: 'Beta' })
  assert(twoStart?.label === 'Start' && twoStart.subtitle === 'Clear start edge for Alpha.', '2-player 63% should be Start')
  assert(twoLean?.label === 'Lean' && twoLean.subtitle === 'Slight lean toward Alpha.', '2-player 58% should be Lean')
  assert(twoClose?.label === 'Close call' && twoClose.subtitle === 'Close call — tough one to call.', '2-player 52% should be Close call')
  assert(!`${twoStart?.subtitle} ${twoLean?.subtitle} ${twoClose?.subtitle}`.toLowerCase().includes('trust your gut'), 'Verdict lines should stay free of the sign-off')

  const fourStart = compare.compareVerdict([
    { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 12, ceiling: 28, firstPlaceRate: 0.51 },
    { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 14, ceiling: 30, firstPlaceRate: 0.22 },
    { playerId: 'c', rank: 3, avg: 16, median: 15, floor: 10, ceiling: 24, firstPlaceRate: 0.17 },
    { playerId: 'd', rank: 4, avg: 12, median: 11, floor: 8, ceiling: 18, firstPlaceRate: 0.10 },
  ], { a: 'Alpha' })
  const fourLean = compare.compareVerdict([
    { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 12, ceiling: 28, firstPlaceRate: 0.34 },
    { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 14, ceiling: 30, firstPlaceRate: 0.26 },
    { playerId: 'c', rank: 3, avg: 16, median: 15, floor: 10, ceiling: 24, firstPlaceRate: 0.22 },
    { playerId: 'd', rank: 4, avg: 12, median: 11, floor: 8, ceiling: 18, firstPlaceRate: 0.18 },
  ], { a: 'Alpha' })
  const fourClose = compare.compareVerdict([
    { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 12, ceiling: 28, firstPlaceRate: 0.29 },
    { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 14, ceiling: 30, firstPlaceRate: 0.26 },
    { playerId: 'c', rank: 3, avg: 16, median: 15, floor: 10, ceiling: 24, firstPlaceRate: 0.24 },
    { playerId: 'd', rank: 4, avg: 12, median: 11, floor: 8, ceiling: 18, firstPlaceRate: 0.21 },
  ], { a: 'Alpha' })
  assert(fourStart?.label === 'Start', '4-player 51% leader should be Start')
  assert(fourLean?.label === 'Lean', '4-player 8-point margin should be Lean')
  assert(fourClose?.label === 'Close call', '4-player 3-point margin should be Close call')

  const sortRows = [
    { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 11, ceiling: 26, firstPlaceRate: 0.4 },
    { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 14, ceiling: 25, firstPlaceRate: 0.3 },
    { playerId: 'c', rank: 3, avg: 16, median: 15, floor: 10, ceiling: 31, firstPlaceRate: 0.3 },
  ]
  assert(compare.sortCompareRows(sortRows, 'avg').map((row) => row.playerId).join(',') === 'a,b,c', 'Avg sort should keep a,b,c')
  assert(compare.sortCompareRows(sortRows, 'floor').map((row) => row.playerId).join(',') === 'b,a,c', 'Safe Floor should rank b first')
  assert(compare.sortCompareRows(sortRows, 'ceiling').map((row) => row.playerId).join(',') === 'c,a,b', 'Chase Upside should rank c first')
  assert(compare.sortCompareRows(sortRows, 'floor')[0].rank === 1, 'Sorted rows should be re-ranked from #1')

  const fakeProjections = new Map([
    ['a', { player: { id: 'a' }, bye: false, points: 18.44 }],
    ['b', { player: { id: 'b' }, bye: false, points: 16.2 }],
    ['c', { player: { id: 'c' }, bye: false, points: 18.36 }],
    ['d', { player: { id: 'd' }, bye: true, points: 0 }],
  ])
  assert(compare.highestProjectedIds(['a'], fakeProjections).length === 0, 'A single selected player should not get a projection highlight')
  assert(compare.highestProjectedIds(['a', null], fakeProjections).length === 0, 'Fewer than 2 filled slots should not highlight a winner')
  assert(compare.highestProjectedIds(['a', 'b'], fakeProjections).join(',') === 'a', 'Highest displayed projection should win a 2-player compare')
  assert(compare.highestProjectedIds(['a', 'c', 'b'], fakeProjections).sort().join(',') === 'a,c', 'Displayed 18.4 ties should highlight every leader')
  assert(compare.highestProjectedIds(['d', 'b'], fakeProjections).join(',') === 'b', 'Bye players should not beat an active projection')
  assert(compare.topProjectionBadgeLabel(false) === 'Top Projection', 'Unique leader badge should stay projection-based')
  assert(compare.topProjectionBadgeLabel(true) === 'Tied · Highest Proj.', 'Tied leaders should use a neutral projection badge')
  assert(compare.displayedComparePoints(18.44) === 18.4, 'Displayed projection rounding should match card copy')
  assert(
    compare.simLeaderOutsideProjectionLead(['b'], [
      { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 12, ceiling: 28, firstPlaceRate: 0.6 },
      { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 11, ceiling: 26, firstPlaceRate: 0.4 },
    ]),
    'Sim leader outside the projection lead should be detected',
  )
  assert(
    !compare.simLeaderOutsideProjectionLead(['a'], [
      { playerId: 'a', rank: 1, avg: 20, median: 19, floor: 12, ceiling: 28, firstPlaceRate: 0.6 },
      { playerId: 'b', rank: 2, avg: 18, median: 17, floor: 11, ceiling: 26, firstPlaceRate: 0.4 },
    ]),
    'Matching sim and projection leaders should not flag a mismatch',
  )

  const cleanUrl = share.compareShareUrl(16, 'ppr')
  assert(cleanUrl === 'https://fflineupsimulator.blaneware.com/?w=16&sc=ppr', `Clean share URL mismatch: ${cleanUrl}`)
  assert(!cleanUrl.includes('l='), 'Share URL should not include empty lineup params')

  const post = share.compareShareText({
    week: 16,
    scoring: 'PPR',
    scoringPreset: 'ppr',
    verdict: twoClose,
    players: [
      { rank: 1, name: 'Jahmyr Gibbs', pos: 'RB', team: 'DET', matchup: 'vs NYG', avg: 21.6, floor: 14.7, ceiling: 28.8, firstPlaceRate: 0.377 },
      { rank: 2, name: 'Josh Allen', pos: 'QB', team: 'BUF', matchup: '@ DEN', avg: 20.6, floor: 14.1, ceiling: 27.2, firstPlaceRate: 0.322 },
    ],
    matchupUrl: cleanUrl,
  })
  const gutCount = post.toLowerCase().split('trust your gut').length - 1
  assert(post.includes('Who should I start?') && post.includes('Trust your gut and good luck 🤘'), 'Share text should include the casual sign-off once')
  assert(gutCount === 1, `Share text repeated the sign-off ${gutCount} times`)
  assert(post.includes('#FFLineupSimulator') && !post.includes('#FantasyFootballSimulator'), 'Share text should use #FFLineupSimulator')
  assert(post.includes(cleanUrl) && !post.includes('l=-'), 'Share text should use the clean week/scoring URL')
  assert(share.twitterWeightedLength(post) <= 280, `Share text is ${share.twitterWeightedLength(post)} weighted chars`)
  assert(share.twitterWeightedLength('🤘') === 2, 'Emoji should count as 2 weighted characters')
  assert(share.smsShareUrl(post).startsWith('sms:?&body='), 'SMS share URL should use sms:?&body=')
  assert(share.facebookShareUrl(cleanUrl, post).includes('facebook.com/sharer/sharer.php'), 'Facebook share URL should use the sharer endpoint')
  assert(share.emailShareUrl('Who should I start?', post).startsWith('mailto:?subject='), 'Email share URL should use mailto')
  const xIntent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(post)}`
  assert(xIntent.includes('twitter.com/intent/tweet'), 'X intent URL should be present')
  assert(post.includes('#FFLineupSimulator') && post.includes(cleanUrl), 'Share builders should keep the clean URL and hashtag')

  const chasePlayer = players.PLAYERS.find((player) => player.name === "Ja'Marr Chase")
  const gibbsPlayer = players.PLAYERS.find((player) => player.name === 'Jahmyr Gibbs')
  const dstPlayer = players.PLAYERS.find((player) => player.pos === 'DST')
  const kicker = players.PLAYERS.find((player) => player.pos === 'K')
  assert(kelce && chasePlayer && gibbsPlayer && dstPlayer && kicker, 'Expected QB/RB/WR/TE/DST/K fixtures')

  function assertPills(player, required, forbidden, label) {
    const pills = statLine.compareStatPills(week16.get(player.id))
    const text = pills.join(' | ')
    assert(pills.every((pill) => pill && !pill.includes('NaN') && !pill.includes('undefined')), `${label} pills contain invalid values: ${text}`)
    for (const token of required) {
      assert(pills.some((pill) => pill.includes(token)), `${label} missing ${token}: ${text}`)
    }
    for (const token of forbidden) {
      assert(!pills.some((pill) => pill.includes(token)), `${label} should hide ${token}: ${text}`)
    }
    return pills
  }

  assertPills(allen, ['pass yds', 'pass TD', 'INT', 'rush yds'], [], 'Josh Allen QB')
  assert(week16.get(allen.id).stats.rushTD >= 0.1, 'Josh Allen should have modeled rush TD')
  assertPills(allen, ['rush TD'], [], 'Josh Allen QB rush TD')
  assertPills(gibbsPlayer, ['rush yds', 'rec', 'rec yds', 'TD'], [], 'Jahmyr Gibbs RB')
  const chasePills = assertPills(chasePlayer, ['rec', 'rec yds', 'TD'], ['rush yds'], "Ja'Marr Chase WR")
  const kelcePills = assertPills(kelce, ['rec', 'rec yds', 'TD'], ['rush yds'], 'Travis Kelce TE')
  assert(!chasePills.some((pill) => pill.endsWith(' yds') && !pill.includes('rec yds')), `Chase should label receiving yards as rec yds: ${chasePills.join(', ')}`)
  assert(!kelcePills.some((pill) => pill.endsWith(' yds') && !pill.includes('rec yds')), `Kelce should label receiving yards as rec yds: ${kelcePills.join(', ')}`)
  const dstProj = week16.get(dstPlayer.id)
  assert(dstProj && Number.isFinite(dstProj.stats.forcedFumbles) && dstProj.stats.forcedFumbles > 0, 'D/ST forced fumbles should be a finite modeled value')
  assert(dstProj && Number.isFinite(dstProj.stats.safeties) && dstProj.stats.safeties >= 0.05, 'D/ST safeties should be a finite modeled value')
  assert(dstProj && Number.isFinite(dstProj.stats.yardsAllowed) && dstProj.stats.yardsAllowed > 200 && dstProj.stats.yardsAllowed < 500, 'D/ST yards allowed should land in a realistic weekly range')
  const dstPills = assertPills(dstPlayer, ['sacks', 'INT', 'FR', 'FF', 'SAF', 'PA', 'yds agn'], ['NaN'], `${dstPlayer.name} D/ST`)
  const kPills = assertPills(kicker, ['FG', 'XP'], ['NaN'], `${kicker.name} K`)
  assert(dstPills.length > 0 && kPills.length > 0, 'D/ST and K should render real projected pills')

  console.log(`player compare checks passed in ${elapsed.toFixed(1)}ms for 4-player / 10,000 sims`)
} finally {
  await server.close()
}
