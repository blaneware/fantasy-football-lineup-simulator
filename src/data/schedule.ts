import type { Game, WeekMatchup } from '../lib/types'
import { TEAM_IDS } from './teams'

/** Official 2026 bye weeks. */
export const BYE_WEEKS: Record<string, number> = {
  CAR: 5,
  KC: 5,
  CIN: 6,
  DET: 6,
  MIA: 6,
  MIN: 6,
  BUF: 7,
  JAX: 7,
  LAC: 7,
  WAS: 7,
  HOU: 8,
  NO: 8,
  NYG: 8,
  SF: 8,
  PIT: 9,
  TEN: 9,
  CHI: 10,
  DEN: 10,
  PHI: 10,
  TB: 10,
  ATL: 11,
  CLE: 11,
  GB: 11,
  LAR: 11,
  NE: 11,
  SEA: 11,
  BAL: 13,
  IND: 13,
  LV: 13,
  NYJ: 13,
  ARI: 14,
  DAL: 14,
}

/**
 * 2026 regular-season slate, team by team.
 * Tokens: @OPP away, OPP home, BYE.
 */
const SLATES: Record<string, string> = {
  ARI: '@LAC SEA @SF @NYG DET @LAR DEN @DAL @SEA LAR @KC WAS PHI BYE NYJ @NO LV SF',
  ATL: '@PIT CAR @GB @NO BAL CHI SF @TB CIN KC BYE @MIN DET @CLE @WAS TB NO @CAR',
  BAL: '@IND NO @DAL TEN @ATL @CLE CIN @BUF JAX LAC @CAR @HOU BYE TB @PIT CLE @CIN PIT',
  BUF: '@HOU DET LAC NE @LAR @LV BYE BAL @MIN @NYJ MIA KC @NE @GB CHI @DEN @MIA NYJ',
  CAR: 'CHI @ATL @CLE DET BYE @PHI TB @GB DEN @NO BAL @TB @MIN NO CIN @PIT SEA ATL',
  CHI: '@CAR MIN PHI NYJ @GB @ATL NE @SEA TB BYE NO @DET JAX @MIA @BUF GB DET @MIN',
  CIN: 'TB @HOU @PIT JAX @MIA BYE @BAL TEN @ATL PIT @WAS NO @CLE KC @CAR @IND BAL CLE',
  CLE: '@JAX @TB CAR PIT @NYJ BAL @TEN @PIT @NO HOU BYE LV CIN ATL @NYG @BAL IND @CIN',
  DAL: '@NYG WAS BAL @HOU TB @GB @PHI ARI @IND SF TEN PHI @SEA BYE @LAR JAX NYG @WAS',
  DEN: '@KC JAX LAR @SF @LAC SEA @ARI KC @CAR BYE LV @PIT MIA @NYJ @LV BUF @NE LAC',
  DET: 'NO @BUF NYJ @CAR @ARI BYE GB MIN @MIA NE TB CHI @ATL TEN @MIN NYG @CHI @GB',
  GB: '@MIN @NYJ ATL @TB CHI DAL @DET CAR @NE MIN BYE @LAR @NO BUF MIA @CHI HOU DET',
  HOU: 'BUF CIN @IND DAL @TEN @JAX NYG BYE @LAC @CLE IND BAL @PIT @WAS JAX @PHI @GB TEN',
  IND: 'BAL @KC HOU @WAS @PIT TEN @MIN @JAX DAL MIA @HOU NYG BYE @PHI @TEN CIN @CLE JAX',
  JAX: 'CLE @DEN NE @CIN PHI HOU BYE IND @BAL @TEN @NYG TEN @CHI PIT @HOU @DAL WAS @IND',
  KC: 'DEN IND @MIA @LV BYE LAC @SEA @DEN NYJ @ATL ARI @BUF @LAR @CIN NE SF @LAC LV',
  LV: 'MIA @LAC @NO KC @NE BUF LAR @NYJ @SF SEA @DEN @CLE BYE LAC DEN TEN @ARI @KC',
  LAC: 'ARI LV @BUF @SEA DEN @KC BYE @LAR HOU @BAL NYJ NE @TB @LV SF @MIA KC @DEN',
  LAR: 'SF NYG @DEN @PHI BUF ARI @LV LAC @WAS @ARI BYE GB KC @SF DAL @SEA @TB SEA',
  MIA: '@LV @SF KC @MIN CIN BYE @NYJ NE DET @IND @BUF NYJ @DEN CHI @GB LAC BUF @NE',
  MIN: 'GB @CHI @TB MIA @NO BYE IND @DET BUF @GB @SF ATL CAR @NE DET WAS @NYJ CHI',
  NE: '@SEA PIT @JAX @BUF LV NYJ @CHI @MIA GB @DET BYE @LAC BUF MIN @KC @NYJ DEN MIA',
  NO: '@DET @BAL LV ATL MIN @NYG PIT BYE CLE CAR @CHI @CIN GB @CAR @TB ARI @ATL TB',
  NYG: 'DAL @LAR TEN ARI @WAS NO @HOU BYE @PHI WAS JAX @IND SF @SEA CLE @DET @DAL PHI',
  NYJ: '@TEN GB @DET @CHI CLE @NE MIA LV @KC BUF @LAC @MIA BYE DEN @ARI NE MIN @BUF',
  PHI: 'WAS @TEN @CHI LAR @JAX CAR DAL @WAS NYG BYE PIT @DAL @ARI IND SEA HOU @SF @NYG',
  PIT: 'ATL @NE CIN @CLE IND @TB @NO CLE BYE @CIN @PHI DEN HOU @JAX BAL CAR @TEN @BAL',
  SF: '@LAR MIA ARI DEN @SEA WAS @ATL BYE LV @DAL MIN SEA @NYG LAR @LAC @KC PHI @ARI',
  SEA: 'NE @ARI @WAS LAC SF @DEN KC CHI ARI @LV BYE @SF DAL NYG @PHI LAR @CAR @LAR',
  TB: '@CIN CLE MIN GB @DAL PIT @CAR ATL @CHI BYE @DET CAR LAC @BAL NO @ATL LAR @NO',
  TEN: 'NYJ PHI @NYG @BAL HOU @IND CLE @CIN BYE JAX @DAL @JAX WAS @DET IND @LV PIT @HOU',
  WAS: '@PHI @DAL SEA IND NYG @SF BYE PHI LAR @NYG CIN @ARI @TEN HOU ATL @MIN @JAX DAL',
}

function normalizeTeam(token: string): string {
  return token === 'JAC' ? 'JAX' : token
}

function parseSlate(team: string, slate: string): WeekMatchup[] {
  const tokens = slate.trim().split(/\s+/)
  if (tokens.length !== 18) {
    throw new Error(`${team} slate has ${tokens.length} weeks`)
  }
  return tokens.map((raw, index) => {
    const week = index + 1
    if (raw === 'BYE') {
      return { week, team, opponent: null, home: false, bye: true }
    }
    const away = raw.startsWith('@')
    const opponent = normalizeTeam(away ? raw.slice(1) : raw)
    return { week, team, opponent, home: !away, bye: false }
  })
}

export const TEAM_WEEKS: Record<string, WeekMatchup[]> = Object.fromEntries(
  TEAM_IDS.map((team) => [team, parseSlate(team, SLATES[team] ?? '')]),
)

export const GAMES: Game[] = TEAM_IDS.flatMap((team) =>
  TEAM_WEEKS[team]
    .filter((slot) => !slot.bye && slot.home && slot.opponent)
    .map((slot) => ({ week: slot.week, away: slot.opponent as string, home: team })),
)

const LIVE_WEEKS: Record<number, Record<string, WeekMatchup>> = {}
let liveScheduleRevision = 0

export function fallbackMatchupFor(team: string, week: number): WeekMatchup {
  const slot = TEAM_WEEKS[team]?.[week - 1]
  if (!slot) {
    return { week, team, opponent: null, home: false, bye: true }
  }
  return slot
}

export function applyLiveWeekSlate(week: number, slate: Record<string, WeekMatchup>): void {
  LIVE_WEEKS[week] = slate
  liveScheduleRevision += 1
}

export function clearLiveSchedule(): void {
  for (const key of Object.keys(LIVE_WEEKS)) {
    delete LIVE_WEEKS[Number(key)]
  }
  liveScheduleRevision += 1
}

export function liveScheduleRevisionId(): number {
  return liveScheduleRevision
}

export function scheduleSourceFor(week: number): 'live' | 'fallback' {
  return LIVE_WEEKS[week] ? 'live' : 'fallback'
}

export function matchupFor(team: string, week: number): WeekMatchup {
  const live = LIVE_WEEKS[week]?.[team]
  if (live) return live
  return fallbackMatchupFor(team, week)
}

export function teamsOnBye(week: number): string[] {
  return TEAM_IDS.filter((team) => matchupFor(team, week).bye)
}

export function validateSchedule(): string[] {
  const errors: string[] = []
  for (const team of TEAM_IDS) {
    const weeks = TEAM_WEEKS[team]
    if (!weeks || weeks.length !== 18) {
      errors.push(`${team} missing slate`)
      continue
    }
    const bye = weeks.find((slot) => slot.bye)
    if (!bye || bye.week !== BYE_WEEKS[team]) {
      errors.push(`${team} bye mismatch`)
    }
    const games = weeks.filter((slot) => !slot.bye)
    if (games.length !== 17) errors.push(`${team} has ${games.length} games`)
    for (const slot of games) {
      if (!slot.opponent || !TEAM_WEEKS[slot.opponent]) {
        errors.push(`${team} week ${slot.week} bad opponent`)
        continue
      }
      const other = TEAM_WEEKS[slot.opponent][slot.week - 1]
      if (!other || other.bye || other.opponent !== team || other.home === slot.home) {
        errors.push(`${team} week ${slot.week} not reciprocal vs ${slot.opponent}`)
      }
    }
  }
  for (let week = 1; week <= 18; week += 1) {
    const playing = TEAM_IDS.filter((team) => !TEAM_WEEKS[team][week - 1].bye)
    if (playing.length % 2 !== 0) errors.push(`Week ${week} odd team count`)
    const expectedByes = TEAM_IDS.filter((team) => BYE_WEEKS[team] === week).length
    const actualByes = 32 - playing.length
    if (expectedByes !== actualByes) errors.push(`Week ${week} bye count ${actualByes}`)
  }
  return errors
}
