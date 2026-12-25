import { TEAMS } from '../data/teams'

function channel(hex: string, start: number): number {
  return Number.parseInt(hex.slice(start, start + 2), 16)
}

function luminance(hex: string): number {
  const value = hex.replace('#', '')
  if (value.length !== 6) return 0.5
  const r = channel(value, 0)
  const g = channel(value, 2)
  const b = channel(value, 4)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

export function teamAccent(abbr: string): string {
  const team = TEAMS[abbr]
  if (!team) return '#93A4C7'
  return luminance(team.color) < 0.18 ? team.alt : team.color
}
