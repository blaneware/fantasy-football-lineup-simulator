import type { Position, SlotType } from './types'

export const POSITION_COLORS: Record<Position | 'FLEX' | 'SF', string> = {
  QB: '#c084fc',
  RB: '#00FFF9',
  WR: '#34d399',
  TE: '#f472b6',
  K: '#fb923c',
  DST: '#818cf8',
  FLEX: '#cbd5e1',
  SF: '#cbd5e1',
}

export function positionLabel(pos: Position | SlotType | string): string {
  if (pos === 'DST' || pos === 'DEF' || pos === 'D/ST') return 'D/ST'
  if (pos === 'SF' || pos === 'SUPERFLEX' || pos === 'SUPER_FLEX') return 'SUPERFLEX'
  return pos
}

export function positionClass(pos: Position | SlotType | string): string {
  if (pos === 'DST' || pos === 'DEF' || pos === 'D/ST') return 'DST'
  if (pos === 'SF' || pos === 'SUPERFLEX' || pos === 'SUPER_FLEX') return 'SF'
  if (pos === 'FLEX' || pos === 'W/R/T' || pos === 'W/R' || pos === 'W/T') return 'FLEX'
  return pos
}
