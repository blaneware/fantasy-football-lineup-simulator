import { TEAMS } from '../data/teams'

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const raw = hex.replace('#', '').trim()
  if (raw.length !== 6) return null
  const value = Number.parseInt(raw, 16)
  if (!Number.isFinite(value)) return null
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 }
}

function luminance(hex: string): number {
  const rgb = hexToRgb(hex)
  if (!rgb) return 0
  return (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255
}

/** Readable NFL accent for dark navy cards. Dark primaries fall back to the team alt color. */
export function teamAccentColor(abbr: string): string {
  const team = TEAMS[abbr]
  if (!team) return '#93A4C7'
  if (luminance(team.color) < 0.22) return team.alt
  return team.color
}

export function teamAccentBorder(abbr: string): { borderLeft: string } {
  return { borderLeft: `3px solid ${teamAccentColor(abbr)}` }
}
