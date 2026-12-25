import { pts } from './format'
import type { PlayerProjection } from './types'

export function compareStatPills(proj: PlayerProjection): string[] {
  if (proj.bye) return ['BYE · 0.0 projected']
  const stats = proj.stats
  const pos = proj.player.pos
  if (pos === 'QB') {
    return [
      `${pts(stats.passYds, 0)} pass yds`,
      `${pts(stats.passTD)} pass TD`,
      `${pts(stats.passINT)} INT`,
      `${pts(stats.rushYds, 0)} rush yds`,
    ]
  }
  if (pos === 'K') {
    const fg = stats.fgShort + stats.fgMid + stats.fgLong
    return [`${pts(fg)} FG`, `${pts(stats.xp)} XP`]
  }
  if (pos === 'DST') {
    return [
      `${pts(stats.sacks)} sacks`,
      `${pts(stats.dstInt)} INT`,
      `${pts(stats.dstFR)} FR`,
      `${pts(stats.ptsAllowed, 0)} PA`,
    ]
  }
  return [
    `${pts(stats.rushYds, 0)} rush yds`,
    `${pts(stats.rec)} rec`,
    `${pts(stats.recYds, 0)} yds`,
    `${pts(stats.recTD + stats.rushTD)} TD`,
  ]
}
