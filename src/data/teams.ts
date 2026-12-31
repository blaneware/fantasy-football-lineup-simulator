import type { Team } from '../lib/types'

export const TEAMS: Record<string, Team> = {
  ARI: { abbr: 'ARI', city: 'Arizona', name: 'Cardinals', color: '#97233F', alt: '#FFB612' },
  ATL: { abbr: 'ATL', city: 'Atlanta', name: 'Falcons', color: '#A71930', alt: '#A5ACAF' },
  BAL: { abbr: 'BAL', city: 'Baltimore', name: 'Ravens', color: '#241773', alt: '#9E7C0C' },
  BUF: { abbr: 'BUF', city: 'Buffalo', name: 'Bills', color: '#00338D', alt: '#C60C30' },
  CAR: { abbr: 'CAR', city: 'Carolina', name: 'Panthers', color: '#0085CA', alt: '#101820' },
  CHI: { abbr: 'CHI', city: 'Chicago', name: 'Bears', color: '#0B162A', alt: '#C83803' },
  CIN: { abbr: 'CIN', city: 'Cincinnati', name: 'Bengals', color: '#FB4F14', alt: '#000000' },
  CLE: { abbr: 'CLE', city: 'Cleveland', name: 'Browns', color: '#311D00', alt: '#FF3C00' },
  DAL: { abbr: 'DAL', city: 'Dallas', name: 'Cowboys', color: '#003594', alt: '#869397' },
  DEN: { abbr: 'DEN', city: 'Denver', name: 'Broncos', color: '#FB4F14', alt: '#002244' },
  DET: { abbr: 'DET', city: 'Detroit', name: 'Lions', color: '#0076B6', alt: '#B0B7BC' },
  GB: { abbr: 'GB', city: 'Green Bay', name: 'Packers', color: '#203731', alt: '#FFB612' },
  HOU: { abbr: 'HOU', city: 'Houston', name: 'Texans', color: '#03202F', alt: '#A71930' },
  IND: { abbr: 'IND', city: 'Indianapolis', name: 'Colts', color: '#002C5F', alt: '#A2AAAD' },
  JAX: { abbr: 'JAX', city: 'Jacksonville', name: 'Jaguars', color: '#006778', alt: '#D7A22A' },
  KC: { abbr: 'KC', city: 'Kansas City', name: 'Chiefs', color: '#E31837', alt: '#FFB81C' },
  LV: { abbr: 'LV', city: 'Las Vegas', name: 'Raiders', color: '#000000', alt: '#A5ACAF' },
  LAC: { abbr: 'LAC', city: 'Los Angeles', name: 'Chargers', color: '#0080C6', alt: '#FFC20E' },
  LAR: { abbr: 'LAR', city: 'Los Angeles', name: 'Rams', color: '#003594', alt: '#FFA300' },
  MIA: { abbr: 'MIA', city: 'Miami', name: 'Dolphins', color: '#008E97', alt: '#FC4C02' },
  MIN: { abbr: 'MIN', city: 'Minnesota', name: 'Vikings', color: '#4F2683', alt: '#FFC62F' },
  NE: { abbr: 'NE', city: 'New England', name: 'Patriots', color: '#002244', alt: '#C60C30' },
  NO: { abbr: 'NO', city: 'New Orleans', name: 'Saints', color: '#D3BC8D', alt: '#101820' },
  NYG: { abbr: 'NYG', city: 'New York', name: 'Giants', color: '#0B2265', alt: '#A71930' },
  NYJ: { abbr: 'NYJ', city: 'New York', name: 'Jets', color: '#125740', alt: '#000000' },
  PHI: { abbr: 'PHI', city: 'Philadelphia', name: 'Eagles', color: '#004C54', alt: '#A5ACAF' },
  PIT: { abbr: 'PIT', city: 'Pittsburgh', name: 'Steelers', color: '#FFB612', alt: '#101820' },
  SF: { abbr: 'SF', city: 'San Francisco', name: '49ers', color: '#AA0000', alt: '#B3995D' },
  SEA: { abbr: 'SEA', city: 'Seattle', name: 'Seahawks', color: '#002244', alt: '#69BE28' },
  TB: { abbr: 'TB', city: 'Tampa Bay', name: 'Buccaneers', color: '#D50A0A', alt: '#FF7900' },
  TEN: { abbr: 'TEN', city: 'Tennessee', name: 'Titans', color: '#0C2340', alt: '#4B92DB' },
  WAS: { abbr: 'WAS', city: 'Washington', name: 'Commanders', color: '#5A1414', alt: '#FFB612' },
}

export const TEAM_IDS = Object.keys(TEAMS)

export function teamLabel(abbr: string): string {
  if (abbr === 'FA') return 'Free Agent'
  const team = TEAMS[abbr]
  return team ? `${team.city} ${team.name}` : abbr
}
