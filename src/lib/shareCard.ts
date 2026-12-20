import { pts, pct } from './format'
import type { Verdict } from './verdict'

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

export function drawShareCard(canvas: HTMLCanvasElement, input: ShareCardInput): void {
  const width = 1200
  const height = 675
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.fillStyle = '#05091D'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#131B38'
  roundRect(ctx, 36, 36, width - 72, height - 72, 28)
  ctx.fill()
  ctx.strokeStyle = '#2A3A66'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 22px Outfit, sans-serif'
  ctx.fillText('FANTASY FOOTBALL LINEUP SIMULATOR', 72, 92)

  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 20px Outfit, sans-serif'
  ctx.fillText(`2026 Week ${input.week}  ·  ${input.scoring}`, 72, 126)

  ctx.fillStyle = '#F4F7FF'
  ctx.font = '700 54px Outfit, sans-serif'
  const headline = input.verdict ? input.verdict.label : 'Lineup locked'
  ctx.fillText(headline, 72, 196)

  ctx.fillStyle = input.verdict?.tone === 'bad' ? '#fb7185' : input.verdict?.tone === 'caution' ? '#fbbf24' : '#34d399'
  ctx.font = '700 84px "IBM Plex Mono", monospace'
  ctx.fillText(input.winProb == null ? '—' : pct(input.winProb), 72, 292)
  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 22px Outfit, sans-serif'
  ctx.fillText('win probability', 72, 326)

  ctx.fillStyle = '#F4F7FF'
  ctx.font = '700 36px "IBM Plex Mono", monospace'
  ctx.fillText(`${pts(input.youScore)}  vs  ${pts(input.oppScore)}`, 72, 386)
  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 20px Outfit, sans-serif'
  ctx.fillText(`Floor ${pts(input.floor)}   Median ${pts(input.median)}   Ceiling ${pts(input.ceiling)}`, 72, 420)

  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 18px Outfit, sans-serif'
  ctx.fillText('TOP STARTERS', 700, 168)
  ctx.font = '500 22px Outfit, sans-serif'
  input.starters.slice(0, 8).forEach((starter, index) => {
    const y = 210 + index * 42
    ctx.fillStyle = '#93A4C7'
    ctx.fillText(starter.slot, 700, y)
    ctx.fillStyle = '#F4F7FF'
    const name = wrapText(ctx, starter.name, 280)[0] ?? starter.name
    ctx.fillText(name, 790, y)
    ctx.fillStyle = '#00FFF9'
    ctx.font = '600 22px "IBM Plex Mono", monospace'
    ctx.fillText(pts(starter.points), 1088, y)
    ctx.font = '500 22px Outfit, sans-serif'
  })

  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 18px Outfit, sans-serif'
  ctx.fillText('Simulated with a 10,000-trial Monte Carlo engine', 72, 612)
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

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a')
  link.download = filename
  link.href = canvas.toDataURL('image/png')
  link.click()
}

export function sharePostText(input: ShareCardInput): string {
  const win = input.winProb == null ? 'lineup set' : `${pct(input.winProb)} win probability`
  const verdict = input.verdict ? ` · ${input.verdict.label}` : ''
  const stars = input.starters.slice(0, 4).map((starter) => starter.name).join(', ')
  return [
    `Fantasy Football Lineup Simulator · 2026 Week ${input.week}`,
    `${win}${verdict}`,
    `Projected ${pts(input.youScore)} vs ${pts(input.oppScore)}`,
    stars ? `Starters: ${stars}` : '',
    '#FantasyFootball #LineupSimulator',
  ].filter(Boolean).join('\n')
}

export function xIntentUrl(text: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`
}
