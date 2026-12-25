import { pts, pct } from './format'
import type { Verdict } from './verdict'

export const PUBLIC_APP_URL = 'https://fflineupsimulator.blaneware.com'
export const SHARE_HASHTAGS = '#FantasyFootball #StartSit #FantasyFootballSimulator'

export interface ShareCardInput {
  week: number
  scoring: string
  winProb: number | null
  verdict: Verdict | null
  youScore: number
  oppScore: number
  floor: number
  median: number
  ceiling: number
  starters: { slot: string; name: string; pos: string; points: number }[]
  matchupUrl: string
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current)
      current = word
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines
}

export function publicMatchupUrl(search = window.location.search): string {
  return `${PUBLIC_APP_URL}/${search}`
}

export function drawShareCard(canvas: HTMLCanvasElement, input: ShareCardInput): void {
  const width = 2400
  const height = 1350
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.fillStyle = '#05091D'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#131B38'
  roundRect(ctx, 56, 56, width - 112, height - 112, 48)
  ctx.fill()
  ctx.strokeStyle = '#2A3A66'
  ctx.lineWidth = 4
  ctx.stroke()

  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 40px Outfit, sans-serif'
  ctx.fillText('FANTASY FOOTBALL LINEUP SIMULATOR', 120, 160)

  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 34px Outfit, sans-serif'
  ctx.fillText(`2026 Week ${input.week}  ·  ${input.scoring}  ·  10,000 sims`, 120, 214)

  ctx.fillStyle = '#F4F7FF'
  ctx.font = '700 84px Outfit, sans-serif'
  ctx.fillText(input.verdict ? input.verdict.label : 'Lineup locked', 120, 330)

  const winColor = input.verdict?.tone === 'bad' ? '#fb7185' : input.verdict?.tone === 'caution' ? '#fbbf24' : '#34d399'
  ctx.fillStyle = winColor
  ctx.font = '700 148px "IBM Plex Mono", monospace'
  ctx.fillText(input.winProb == null ? '—' : pct(input.winProb), 120, 500)
  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 36px Outfit, sans-serif'
  ctx.fillText('win probability', 120, 556)

  const barX = 120
  const barY = 590
  const barW = 980
  ctx.fillStyle = '#1b2748'
  roundRect(ctx, barX, barY, barW, 28, 14)
  ctx.fill()
  if (input.winProb != null) {
    ctx.fillStyle = winColor
    roundRect(ctx, barX, barY, Math.max(28, barW * input.winProb), 28, 14)
    ctx.fill()
  }

  ctx.fillStyle = '#F4F7FF'
  ctx.font = '700 64px "IBM Plex Mono", monospace'
  ctx.fillText(`${pts(input.youScore)}  vs  ${pts(input.oppScore)}`, 120, 710)
  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 32px Outfit, sans-serif'
  ctx.fillText(`Floor ${pts(input.floor)}    Median ${pts(input.median)}    Ceiling ${pts(input.ceiling)}`, 120, 768)

  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 30px Outfit, sans-serif'
  ctx.fillText('TOP STARTERS', 1280, 250)
  input.starters.slice(0, 8).forEach((starter, index) => {
    const y = 320 + index * 78
    ctx.fillStyle = '#93A4C7'
    ctx.font = '600 30px Outfit, sans-serif'
    ctx.fillText(starter.slot, 1280, y)
    ctx.fillStyle = '#F4F7FF'
    ctx.font = '600 34px Outfit, sans-serif'
    const name = wrapText(ctx, starter.name, 620)[0] ?? starter.name
    ctx.fillText(name, 1480, y)
    ctx.fillStyle = '#00FFF9'
    ctx.font = '700 34px "IBM Plex Mono", monospace'
    ctx.fillText(pts(starter.points), 2140, y)
  })

  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 30px Outfit, sans-serif'
  ctx.fillText('Think your squad beats it? Run yours free.', 120, 1188)
  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 34px Outfit, sans-serif'
  ctx.fillText('fflineupsimulator.blaneware.com', 120, 1240)
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function drawCompareShareCard(
  canvas: HTMLCanvasElement,
  input: {
    week: number
    scoring: string
    verdictLabel: string
    verdictSubtitle: string
    players: {
      rank: number
      name: string
      pos: string
      team: string
      matchup: string
      avg: number
      floor: number
      ceiling: number
      firstPlaceRate: number
    }[]
  },
): void {
  const width = 2400
  const height = 1350
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.fillStyle = '#05091D'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#131B38'
  roundRect(ctx, 56, 56, width - 112, height - 112, 48)
  ctx.fill()
  ctx.strokeStyle = '#2A3A66'
  ctx.lineWidth = 4
  ctx.stroke()

  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 40px Outfit, sans-serif'
  ctx.fillText('WHO SHOULD I START?  ·  START OR SIT', 120, 160)

  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 34px Outfit, sans-serif'
  ctx.fillText(`2026 Week ${input.week}  ·  ${input.scoring}  ·  10,000 sims`, 120, 214)

  ctx.fillStyle = '#34d399'
  ctx.font = '700 64px Outfit, sans-serif'
  ctx.fillText(input.verdictLabel, 120, 310)
  ctx.fillStyle = '#F4F7FF'
  ctx.font = '600 40px Outfit, sans-serif'
  ctx.fillText(input.verdictSubtitle, 120, 368)

  input.players.forEach((player, index) => {
    const y = 470 + index * 170
    ctx.fillStyle = '#00FFF9'
    ctx.font = '700 42px "IBM Plex Mono", monospace'
    ctx.fillText(`#${player.rank}`, 120, y)
    ctx.fillStyle = '#F4F7FF'
    ctx.font = '700 42px Outfit, sans-serif'
    ctx.fillText(player.name, 230, y)
    ctx.fillStyle = '#93A4C7'
    ctx.font = '500 28px Outfit, sans-serif'
    ctx.fillText(`${player.team} · ${player.pos}  ·  ${player.matchup}`, 230, y + 42)
    ctx.fillStyle = '#00FFF9'
    ctx.font = '700 36px "IBM Plex Mono", monospace'
    ctx.fillText(`${pts(player.avg)} avg`, 1480, y)
    ctx.fillStyle = '#93A4C7'
    ctx.font = '500 28px Outfit, sans-serif'
    ctx.fillText(`Floor ${pts(player.floor)}   Ceil ${pts(player.ceiling)}   #1 ${(player.firstPlaceRate * 100).toFixed(1)}%`, 1480, y + 42)
  })

  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 30px Outfit, sans-serif'
  ctx.fillText('Projections vary. Trust your gut.', 120, 1188)
  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 34px Outfit, sans-serif'
  ctx.fillText('fflineupsimulator.blaneware.com', 120, 1240)
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a')
  link.download = filename
  link.href = canvas.toDataURL('image/png')
  link.click()
}

export function sharePostText(input: ShareCardInput): string {
  const win = input.winProb == null ? 'a locked lineup' : `${pct(input.winProb)} win probability`
  return [
    `My 2026 Week ${input.week} lineup just hit ${win} (${pts(input.youScore)} vs ${pts(input.oppScore)}) across 10,000 sims. Who should I start? Run a free start or sit sim:`,
    input.matchupUrl,
    SHARE_HASHTAGS,
  ].join('\n')
}

export function challengeText(input: ShareCardInput): string {
  const win = input.winProb == null ? 'a full lineup' : `${pct(input.winProb)} win probability`
  return [
    `Challenge: my Week ${input.week} squad just hit ${win} (${pts(input.youScore)} vs ${pts(input.oppScore)}).`,
    'Think your lineup beats it? Run the matchup free:',
    input.matchupUrl,
  ].join('\n')
}

export function xIntentUrl(text: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`
}
