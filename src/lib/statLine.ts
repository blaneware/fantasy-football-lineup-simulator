import { pts } from './format'
import type { PlayerProjection } from './types'

function pill(value: number, label: string, digits = 1): string | null {
  if (Number(value.toFixed(digits)) === 0) return null
  return `${pts(value, digits)} ${label}`
}

export function compareStatPills(proj: PlayerProjection): string[] {
  if (proj.bye) return ['BYE · 0.0 projected']
  const stats = proj.stats
  const pos = proj.player.pos
  const pills: Array<string | null> = []

  if (pos === 'QB') {
    pills.push(pill(stats.passYds, 'pass yds', 0), pill(stats.passTD, 'pass TD'))
    if (stats.rushTD >= 0.1) pills.push(pill(stats.rushTD, 'rush TD'))
    pills.push(pill(stats.passINT, 'INT'), pill(stats.rushYds, 'rush yds', 0))
  } else if (pos === 'RB') {
    pills.push(
      pill(stats.rushYds, 'rush yds', 0),
      pill(stats.rec, 'rec'),
      pill(stats.recYds, 'rec yds', 0),
      pill(stats.recTD + stats.rushTD, 'TD'),
    )
  } else if (pos === 'WR' || pos === 'TE') {
    pills.push(
      pill(stats.rec, 'rec'),
      pill(stats.recYds, 'rec yds', 0),
      pill(stats.recTD + stats.rushTD, 'TD'),
    )
    if (stats.rushYds >= 10) pills.push(pill(stats.rushYds, 'rush yds', 0))
  } else if (pos === 'K') {
    const fgMade = stats.fgShort + stats.fgMid + stats.fgLong
    pills.push(pill(fgMade, 'FG'))
    if (stats.fgMiss > 0) pills.push(pill(fgMade + stats.fgMiss, 'FGA'))
    pills.push(pill(stats.xp, 'XP'))
  } else if (pos === 'DST') {
    pills.push(
      pill(stats.sacks, 'sacks'),
      pill(stats.dstInt, 'INT'),
      pill(stats.dstFR, 'FR'),
      pill(stats.forcedFumbles, 'FF'),
      pill(stats.dstTD, 'TD'),
      stats.safeties >= 0.05 ? `${pts(stats.safeties)} SAF` : null,
      pill(stats.ptsAllowed, 'PA', 0),
      pill(stats.yardsAllowed, 'yds agn', 0),
    )
  }

  return pills.filter((item): item is string => Boolean(item))
}
