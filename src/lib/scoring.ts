import type { Player, Position, ScoringPreset, ScoringSettings, StatLine } from './types'

export const PRESETS: Record<Exclude<ScoringPreset, 'custom'>, ScoringSettings> = {
  ppr: {
    preset: 'ppr',
    passYd: 0.04,
    passTD: 4,
    passINT: -2,
    rushYd: 0.1,
    rushTD: 6,
    recYd: 0.1,
    recTD: 6,
    rec: 1,
    tePremium: false,
    teBonus: 0.5,
    fum: -2,
    fgShort: 3,
    fgMid: 4,
    fgLong: 5,
    xp: 1,
    fgMiss: -1,
    sack: 1,
    dstInt: 2,
    dstFR: 2,
    dstTD: 6,
  },
  half: {
    preset: 'half',
    passYd: 0.04,
    passTD: 4,
    passINT: -2,
    rushYd: 0.1,
    rushTD: 6,
    recYd: 0.1,
    recTD: 6,
    rec: 0.5,
    tePremium: false,
    teBonus: 0.5,
    fum: -2,
    fgShort: 3,
    fgMid: 4,
    fgLong: 5,
    xp: 1,
    fgMiss: -1,
    sack: 1,
    dstInt: 2,
    dstFR: 2,
    dstTD: 6,
  },
  standard: {
    preset: 'standard',
    passYd: 0.04,
    passTD: 4,
    passINT: -2,
    rushYd: 0.1,
    rushTD: 6,
    recYd: 0.1,
    recTD: 6,
    rec: 0,
    tePremium: false,
    teBonus: 0.5,
    fum: -2,
    fgShort: 3,
    fgMid: 4,
    fgLong: 5,
    xp: 1,
    fgMiss: -1,
    sack: 1,
    dstInt: 2,
    dstFR: 2,
    dstTD: 6,
  },
}

export function presetSettings(preset: Exclude<ScoringPreset, 'custom'>): ScoringSettings {
  return { ...PRESETS[preset] }
}

export function emptyStats(): StatLine {
  return {
    passYds: 0,
    passTD: 0,
    passINT: 0,
    rushYds: 0,
    rushTD: 0,
    rec: 0,
    recYds: 0,
    recTD: 0,
    fum: 0,
    fgShort: 0,
    fgMid: 0,
    fgLong: 0,
    xp: 0,
    fgMiss: 0,
    sacks: 0,
    dstInt: 0,
    dstFR: 0,
    dstTD: 0,
    forcedFumbles: 0,
    safeties: 0,
    yardsAllowed: 0,
    ptsAllowed: 0,
    dstPts: 0,
  }
}

export function scaleStats(stats: StatLine, factor: number): StatLine {
  const next = emptyStats()
  ;(Object.keys(next) as (keyof StatLine)[]).forEach((key) => {
    next[key] = stats[key] * factor
  })
  return next
}

function dstPointsAllowedScore(ptsAllowed: number): number {
  if (ptsAllowed <= 0) return 10
  if (ptsAllowed <= 6) return 7
  if (ptsAllowed <= 13) return 4
  if (ptsAllowed <= 20) return 1
  if (ptsAllowed <= 27) return 0
  if (ptsAllowed <= 34) return -1
  return -4
}

export function scoreStats(stats: StatLine, pos: Position, scoring: ScoringSettings): number {
  if (pos === 'K') {
    return (
      stats.fgShort * scoring.fgShort +
      stats.fgMid * scoring.fgMid +
      stats.fgLong * scoring.fgLong +
      stats.xp * scoring.xp +
      stats.fgMiss * scoring.fgMiss
    )
  }
  if (pos === 'DST') {
    return (
      stats.sacks * scoring.sack +
      stats.dstInt * scoring.dstInt +
      stats.dstFR * scoring.dstFR +
      stats.dstTD * scoring.dstTD +
      dstPointsAllowedScore(stats.ptsAllowed)
    )
  }
  const recPts = scoring.rec + (pos === 'TE' && scoring.tePremium ? scoring.teBonus : 0)
  return (
    stats.passYds * scoring.passYd +
    stats.passTD * scoring.passTD +
    stats.passINT * scoring.passINT +
    stats.rushYds * scoring.rushYd +
    stats.rushTD * scoring.rushTD +
    stats.rec * recPts +
    stats.recYds * scoring.recYd +
    stats.recTD * scoring.recTD +
    stats.fum * scoring.fum
  )
}

export function scorePlayer(player: Player, stats: StatLine, scoring: ScoringSettings): number {
  return scoreStats(stats, player.pos, scoring)
}

export function scoringLabel(scoring: ScoringSettings): string {
  if (scoring.preset === 'ppr') return scoring.tePremium ? 'PPR · TE+' : 'PPR'
  if (scoring.preset === 'half') return scoring.tePremium ? 'Half-PPR · TE+' : 'Half-PPR'
  if (scoring.preset === 'standard') return scoring.tePremium ? 'Standard · TE+' : 'Standard'
  return scoring.tePremium ? 'Custom · TE+' : 'Custom'
}
