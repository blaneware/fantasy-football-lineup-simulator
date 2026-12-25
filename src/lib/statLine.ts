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
    pills.push(
      pill(stats.passYds, 'pass yds', 0),
      pill(stats.passTD, 'pass TD'),
      pill(stats.passINT, 'INT'),
      pill(stats.rushYds, 'rush yds', 0),
    )
  } else if (pos === 'K') {
    pills.push(pill(stats.fgShort + stats.fgMid + stats.fgLong, 'FG'), pill(stats.xp, 'XP'))
  } else if (pos === 'DST') {
    pills.push(
      pill(stats.sacks, 'sacks'),
      pill(stats.dstInt, 'INT'),
      pill(stats.dstFR, 'FR'),
      pill(stats.ptsAllowed, 'PA', 0),
    )
  } else {
    pills.push(
      pill(stats.rushYds, 'rush yds', 0),
      pill(stats.rec, 'rec'),
      pill(stats.recYds, 'yds', 0),
      pill(stats.recTD + stats.rushTD, 'TD'),
    )
  }
  return pills.filter((item): item is string => Boolean(item))
}
