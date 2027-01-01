export type Position = 'QB' | 'RB' | 'WR' | 'TE' | 'K' | 'DST'
export type SlotType = 'QB' | 'RB' | 'WR' | 'TE' | 'FLEX' | 'SF' | 'K' | 'DST'

export type ScoringPreset = 'ppr' | 'half' | 'standard' | 'custom'
export type MatchupGrade = 'Easy' | 'Neutral' | 'Tough'
export type SortKey = 'proj' | 'ceiling' | 'matchup'
export type PosFilter = 'ALL' | Position | 'FLEX'
export type Volatility = 'steady' | 'balanced' | 'volatile'
export type RosterPreset = 'standard' | 'threeWr' | 'twoFlex' | 'superflex' | 'custom'
export type InjuryStatus = 'ACT' | 'Q' | 'D' | 'O' | 'IR' | 'PUP' | 'SUS' | 'EXEMPT'
export type InjurySource = 'espn' | 'sleeper' | 'snapshot'

export interface Team {
  abbr: string
  city: string
  name: string
  color: string
  alt: string
}

export interface StatLine {
  passYds: number
  passTD: number
  passINT: number
  rushYds: number
  rushTD: number
  rec: number
  recYds: number
  recTD: number
  fum: number
  fgShort: number
  fgMid: number
  fgLong: number
  xp: number
  fgMiss: number
  sacks: number
  dstInt: number
  dstFR: number
  dstTD: number
  forcedFumbles: number
  safeties: number
  yardsAllowed: number
  ptsAllowed: number
  dstPts: number
}

export interface Player {
  id: string
  name: string
  team: string
  pos: Position
  stats: StatLine
  volatility: Volatility
  sigma: number
}

export interface InjuryRecord {
  status: InjuryStatus
  source: InjurySource
  updatedAt: string
  bodyPart?: string
  note?: string
}

export interface ScoringSettings {
  preset: ScoringPreset
  passYd: number
  passTD: number
  passINT: number
  rushYd: number
  rushTD: number
  recYd: number
  recTD: number
  rec: number
  tePremium: boolean
  teBonus: number
  fum: number
  fgShort: number
  fgMid: number
  fgLong: number
  xp: number
  fgMiss: number
  sack: number
  dstInt: number
  dstFR: number
  dstTD: number
}

export interface Game {
  week: number
  away: string
  home: string
  kickoff?: string
  completed?: boolean
  statusDetail?: string
  awayScore?: number
  homeScore?: number
}

export interface WeekMatchup {
  week: number
  team: string
  opponent: string | null
  home: boolean
  bye: boolean
}

export interface DefenseRanks {
  QB: number
  RB: number
  WR: number
  TE: number
  K: number
  DST: number
}

export interface PlayerProjection {
  player: Player
  week: number
  bye: boolean
  opponent: string | null
  home: boolean
  oppRank: number | null
  grade: MatchupGrade | null
  factor: number
  stats: StatLine
  points: number
  floor: number
  median: number
  ceiling: number
  sigmaSafe: number
  played?: boolean
  actual?: boolean
  kickoff?: string
  gameLabel?: string
}

export type SlotCounts = Record<SlotType, number>

export interface SlotInstance {
  id: string
  type: SlotType
  label: string
  index: number
}

export type LineupMap = Record<string, string | null>

export interface TeamSummary {
  projected: number
  floor: number
  median: number
  ceiling: number
  byPos: Record<Position, number>
  filled: number
  byes: number
  slots: number
}

export interface SimResult {
  trials: number
  winProb: number
  tieProb: number
  expectedMargin: number
  youMean: number
  oppMean: number
  youHist: number[]
  oppHist: number[]
  binStart: number
  binSize: number
}

export interface AppState {
  week: number
  slots: SlotCounts
  scoring: ScoringSettings
  lineup: LineupMap
  opponent: LineupMap
}
