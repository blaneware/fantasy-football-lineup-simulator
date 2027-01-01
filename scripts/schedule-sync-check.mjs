import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const schedule = await server.ssrLoadModule('/src/data/schedule.ts')
  const nfl = await server.ssrLoadModule('/src/lib/nflSchedule.ts')
  const persist = await server.ssrLoadModule('/src/lib/persist.ts')
  const projections = await server.ssrLoadModule('/src/lib/projections.ts')
  const scoring = await server.ssrLoadModule('/src/lib/scoring.ts')
  const players = await server.ssrLoadModule('/src/data/players.ts')
  const matchup = await server.ssrLoadModule('/src/lib/matchup.ts')

  const fallbackErrors = schedule.validateSchedule()
  assert(fallbackErrors.length === 0, `Fallback schedule is invalid: ${fallbackErrors.join('; ')}`)

  assert(nfl.ESPN_SCOREBOARD_FALLBACK.includes('site.web.api.espn.com'), 'Scoreboard should keep a browser-safe ESPN fallback host')
  assert(nfl.normalizeTeamAbbr('WSH') === 'WAS', 'ESPN WSH should map to WAS')
  assert(nfl.normalizeTeamAbbr('JAC') === 'JAX', 'JAC should map to JAX')
  assert(nfl.clampRegularWeek(16) === 16, 'Week 16 should stay 16')
  assert(nfl.fallbackCurrentWeek(Date.parse('2026-12-26T17:00:00.000Z')) === 16, 'Dec 26 2026 fallback week should be 16')
  assert(nfl.fallbackCurrentWeek(Date.parse('2026-12-22T17:00:00.000Z')) === 15, 'Dec 22 2026 fallback week should be 15')
  assert(nfl.fallbackCurrentWeek(Date.parse('2026-12-28T17:00:00.000Z')) === 17, 'Dec 28 2026 fallback week should be 17')
  assert(nfl.fallbackCurrentWeek(Date.parse('2026-12-31T17:00:00.000Z')) === 17, 'Dec 31 2026 fallback week should be 17')
  assert(nfl.applyHubWeekFloor(16, 2026) === 16, 'Hub week should follow the live week, including Week 16')
  assert(nfl.applyHubWeekFloor(17, 2026) === 17, 'Week 17 should stay 17')
  assert(nfl.applyHubWeekFloor(18, 2026) === 18, 'Week 18 should stay 18')
  assert(nfl.applyHubWeekFloor(1, 2027) === 1, 'Later seasons should keep Week 1')
  assert(nfl.fallbackCurrentWeek(Date.parse('2026-12-31T17:00:00.000Z')) === 17, 'Dec 31 2026 should resolve to Week 17')
  assert(persist.isStandaloneApp() === false, 'Node checks should not look like a Home Screen app')

  const currentPayload = {
    week: { number: 16 },
    season: { type: 2, year: 2026 },
    events: [
      {
        competitions: [{
          competitors: [
            { homeAway: 'home', team: { abbreviation: 'NO' } },
            { homeAway: 'away', team: { abbreviation: 'ARI' } },
          ],
        }],
      },
      {
        competitions: [{
          competitors: [
            { homeAway: 'home', team: { abbreviation: 'DET' } },
            { homeAway: 'away', team: { abbreviation: 'NYG' } },
          ],
        }],
      },
    ],
  }
  assert(nfl.currentWeekFromScoreboard(currentPayload) === 16, 'Live scoreboard week 16 should resolve to 16')
  const parsedTiny = nfl.parseEspnScoreboard(currentPayload, 16)
  assert(parsedTiny?.games.length === 2, 'Parser should read ESPN home/away pairs')
  assert(nfl.slateFromGames(16, parsedTiny.games) == null, 'Incomplete live slates should be rejected')

  const week16Games = [
    ['CIN', 'IND'], ['WAS', 'MIN'], ['HOU', 'PHI'], ['GB', 'CHI'],
    ['BUF', 'DEN'], ['LAR', 'SEA'], ['TB', 'ATL'], ['LAC', 'MIA'],
    ['ARI', 'NO'], ['NE', 'NYJ'], ['CAR', 'PIT'], ['CLE', 'BAL'],
    ['TEN', 'LV'], ['SF', 'KC'], ['JAX', 'DAL'], ['NYG', 'DET'],
  ].map(([away, home]) => ({ week: 16, away, home }))

  const liveSlate = nfl.slateFromGames(16, week16Games)
  assert(liveSlate, 'A complete Week 16 slate should parse')
  assert(liveSlate.NO.opponent === 'ARI' && liveSlate.NO.home === true, 'Saints should host Arizona in Week 16')
  assert(liveSlate.DET.opponent === 'NYG' && liveSlate.DET.home === true, 'Lions should host the Giants in Week 16')
  assert(liveSlate.WAS.opponent === 'MIN' && liveSlate.WAS.home === false, 'Commanders should be at Minnesota in Week 16')

  schedule.clearLiveSchedule()
  const ppr = scoring.presetSettings('ppr')
  const rattler = players.PLAYERS.find((player) => player.name === 'Spencer Rattler')
  const goff = players.PLAYERS.find((player) => player.name === 'Jared Goff')
  const johnson = players.PLAYERS.find((player) => player.name === 'Juwan Johnson')
  const pitts = players.PLAYERS.find((player) => player.name === 'Kyle Pitts')
  const helm = players.PLAYERS.find((player) => player.name === 'Gunnar Helm')
  assert(rattler && goff && johnson && pitts && helm, 'Expected Start/Sit fixture players')

  const fallbackRattler = matchup.matchupSummary(projections.projectPlayer(rattler, 16, ppr))
  const fallbackGoff = matchup.matchupSummary(projections.projectPlayer(goff, 16, ppr))
  assert(fallbackRattler.opponent === 'ARI' && fallbackRattler.home === true, `Fallback Week 16 Rattler should be vs ARI, got ${fallbackRattler.label}`)
  assert(fallbackGoff.opponent === 'NYG' && fallbackGoff.home === true, `Fallback Week 16 Goff should be vs NYG, got ${fallbackGoff.label}`)

  schedule.applyLiveWeekSlate(16, liveSlate)
  assert(schedule.scheduleSourceFor(16) === 'live', 'Week 16 should report a live schedule source after sync')
  const liveRattler = matchup.matchupSummary(projections.projectPlayer(rattler, 16, ppr))
  const liveGoff = matchup.matchupSummary(projections.projectPlayer(goff, 16, ppr))
  const liveJohnson = matchup.matchupSummary(projections.projectPlayer(johnson, 16, ppr))
  const livePitts = matchup.matchupSummary(projections.projectPlayer(pitts, 16, ppr))
  const liveHelm = matchup.matchupSummary(projections.projectPlayer(helm, 16, ppr))
  assert(liveRattler.label.startsWith('vs ARI'), `Live Week 16 Rattler should be vs ARI, got ${liveRattler.label}`)
  assert(liveGoff.label.startsWith('vs NYG'), `Live Week 16 Goff should be vs NYG, got ${liveGoff.label}`)
  assert(liveJohnson.label.startsWith('vs ARI'), `Live Week 16 Juwan Johnson should be vs ARI, got ${liveJohnson.label}`)
  assert(livePitts.label.startsWith('vs TB'), `Live Week 16 Pitts should be vs TB, got ${livePitts.label}`)
  assert(liveHelm.label.startsWith('@ LV'), `Live Week 16 Helm should be @ LV, got ${liveHelm.label}`)

  const week15Rattler = matchup.matchupSummary(projections.projectPlayer(rattler, 15, ppr))
  const week15Goff = matchup.matchupSummary(projections.projectPlayer(goff, 15, ppr))
  assert(week15Rattler.opponent === 'TB' && week15Rattler.home === false, `Week 15 Rattler should stay @ TB, got ${week15Rattler.label}`)
  assert(week15Goff.opponent === 'MIN' && week15Goff.home === false, `Week 15 Goff should stay @ MIN, got ${week15Goff.label}`)

  schedule.clearLiveSchedule()
  assert(schedule.scheduleSourceFor(16) === 'fallback', 'Clearing live data should restore the fallback slate')

  assert(persist.urlHasExplicitWeek('?w=15&sc=ppr') === true, 'Shared week links should count as an explicit week')
  assert(persist.urlHasExplicitWeek('?sc=ppr') === false, 'URLs without w should default to the live week')
  assert(persist.clampWeek(17) === 17, 'Manual week 17 should remain selectable')

  const liveCurrent = await fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard').then((response) => {
    if (!response.ok) throw new Error(`Live ESPN current scoreboard failed (${response.status})`)
    return response.json()
  })
  const liveWeek = nfl.currentWeekFromScoreboard(liveCurrent)
  assert(liveWeek >= 1 && liveWeek <= 18, `Live current week out of range: ${liveWeek}`)
  const hubWeek = nfl.applyHubWeekFloor(liveWeek, liveCurrent.season?.year ?? 2026)
  assert(hubWeek === liveWeek, `Hub current week should match ESPN week ${liveWeek}, got ${hubWeek}`)
  const liveParsed = nfl.parseEspnScoreboard(liveCurrent, liveWeek)
  assert(liveParsed && liveParsed.games.length >= 13, 'Live ESPN scoreboard should return the current week slate')
  const liveCurrentSlate = nfl.slateFromGames(liveParsed.week, liveParsed.games)
  assert(liveCurrentSlate, 'Live ESPN current week should produce a complete slate')

  const liveWeek16 = await fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=16').then((response) => {
    if (!response.ok) throw new Error(`Live ESPN Week 16 scoreboard failed (${response.status})`)
    return response.json()
  })
  const parsedWeek16 = nfl.parseEspnScoreboard(liveWeek16, 16)
  const espnWeek16 = nfl.slateFromGames(16, parsedWeek16.games)
  assert(espnWeek16, 'Live ESPN Week 16 should produce a complete slate')
  const expected = {
    NO: ['ARI', true],
    DET: ['NYG', true],
    CIN: ['IND', false],
    WAS: ['MIN', false],
    TB: ['ATL', false],
    NE: ['NYJ', false],
    SF: ['KC', false],
    CAR: ['PIT', false],
    TEN: ['LV', false],
    JAX: ['DAL', false],
  }
  for (const [team, [opponent, home]] of Object.entries(expected)) {
    const slot = espnWeek16[team]
    assert(slot.opponent === opponent && slot.home === home, `ESPN Week 16 ${team} expected ${home ? 'vs' : '@'} ${opponent}, got ${slot.home ? 'vs' : '@'} ${slot.opponent}`)
    const fallback = schedule.fallbackMatchupFor(team, 16)
    assert(fallback.opponent === opponent && fallback.home === home, `Fallback Week 16 ${team} drifted from ESPN`)
  }

  for (let week = 1; week <= 18; week += 1) {
    const payload = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=${week}`).then((response) => {
      if (!response.ok) throw new Error(`Live ESPN Week ${week} scoreboard failed (${response.status})`)
      return response.json()
    })
    const parsed = nfl.parseEspnScoreboard(payload, week)
    const slate = nfl.slateFromGames(week, parsed.games)
    assert(slate, `Live ESPN Week ${week} should produce a complete slate`)
    for (const team of Object.keys(slate)) {
      const live = slate[team]
      const fallback = schedule.fallbackMatchupFor(team, week)
      assert(
        live.opponent === fallback.opponent && live.home === fallback.home && live.bye === fallback.bye,
        `Week ${week} ${team} fallback ${fallback.bye ? 'BYE' : `${fallback.home ? 'vs' : '@'} ${fallback.opponent}`} drifted from ESPN ${live.bye ? 'BYE' : `${live.home ? 'vs' : '@'} ${live.opponent}`}`,
      )
    }
  }

  const liveWeek17 = await fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=17').then((response) => {
    if (!response.ok) throw new Error(`Live ESPN Week 17 scoreboard failed (${response.status})`)
    return response.json()
  })
  const parsedWeek17 = nfl.parseEspnScoreboard(liveWeek17, 17)
  const espnWeek17 = nfl.slateFromGames(17, parsedWeek17.games)
  assert(espnWeek17, 'Live ESPN Week 17 should produce a complete slate')
  const expectedWeek17 = {
    CIN: ['BAL', true],
    JAX: ['WAS', true],
    LAC: ['KC', true],
    ATL: ['NO', true],
    DAL: ['NYG', true],
    CHI: ['DET', true],
    SF: ['PHI', true],
    NE: ['DEN', true],
    GB: ['HOU', true],
  }
  for (const [team, [opponent, home]] of Object.entries(expectedWeek17)) {
    const slot = espnWeek17[team]
    assert(slot.opponent === opponent && slot.home === home, `ESPN Week 17 ${team} expected ${home ? 'vs' : '@'} ${opponent}, got ${slot.home ? 'vs' : '@'} ${slot.opponent}`)
    const fallback = schedule.fallbackMatchupFor(team, 17)
    assert(fallback.opponent === opponent && fallback.home === home, `Fallback Week 17 ${team} drifted from ESPN`)
  }

  console.log(`schedule sync checks passed; ESPN week ${liveWeek}, hub week ${hubWeek}`)
} finally {
  await server.close()
}
