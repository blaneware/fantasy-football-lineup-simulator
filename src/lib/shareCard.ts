import { pts, pct } from './format'
import { fallbackColors, loadCanvasPhoto, playerInitials } from './playerPhotos'
import type { Position } from './types'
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

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let value = text
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1)
  }
  return `${value}…`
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

function drawAvatarFallback(
  ctx: CanvasRenderingContext2D,
  player: { name: string; team: string; pos: string; playerPos?: string },
  x: number,
  y: number,
  size: number,
): void {
  const colors = fallbackColors(player.team)
  ctx.save()
  ctx.beginPath()
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
  ctx.closePath()
  ctx.fillStyle = colors.background
  ctx.fill()
  ctx.fillStyle = colors.color
  ctx.font = `700 ${Math.round(size * 0.32)}px "IBM Plex Mono", monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    playerInitials({
      id: '',
      name: player.name,
      team: player.team,
      pos: (player.playerPos as Position) || (player.pos === 'D/ST' ? 'DST' : (player.pos as Position)),
    }),
    x + size / 2,
    y + size / 2 + 1,
  )
  ctx.restore()
}

function drawAvatarImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  player: { pos: string; playerPos?: string },
  x: number,
  y: number,
  size: number,
): void {
  const isDst = player.playerPos === 'DST' || player.pos === 'D/ST'
  ctx.save()
  ctx.beginPath()
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()
  ctx.fillStyle = '#182244'
  ctx.fill()
  if (isDst) {
    const pad = size * 0.12
    ctx.drawImage(img, x + pad, y + pad, size - pad * 2, size - pad * 2)
  } else {
    const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight)
    const dw = img.naturalWidth * scale
    const dh = img.naturalHeight * scale
    const dx = x + (size - dw) / 2
    const dy = y + size - dh
    ctx.drawImage(img, dx, dy, dw, dh)
  }
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(147, 164, 199, 0.35)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}

export async function drawCompareShareCard(
  canvas: HTMLCanvasElement,
  input: {
    week: number
    scoring: string
    verdictLabel: string
    verdictSubtitle: string
    players: {
      rank: number
      playerId: string
      name: string
      pos: string
      playerPos: string
      team: string
      matchup: string
      avg: number
      floor: number
      ceiling: number
      firstPlaceRate: number
    }[]
  },
): Promise<void> {
  const width = 1080
  const height = 1350
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const count = Math.max(2, Math.min(4, input.players.length || 2))
  const nameSize = count === 2 ? 40 : count === 3 ? 34 : 30
  const metaSize = count === 2 ? 22 : 20
  const statValueSize = count === 2 ? 30 : count === 3 ? 26 : 24
  const statLabelSize = count === 2 ? 16 : 14
  const rowsTop = 332
  const rowsBottom = 1184
  const rowGap = count === 2 ? 20 : 14
  const rowH = (rowsBottom - rowsTop - rowGap * (count - 1)) / count
  const scaleMax = Math.max(...input.players.map((player) => player.ceiling), 1)

  ctx.fillStyle = '#05091D'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#131B38'
  roundRect(ctx, 36, 36, width - 72, height - 72, 36)
  ctx.fill()
  ctx.strokeStyle = '#2A3A66'
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 40px Outfit, sans-serif'
  ctx.fillText('WHO SHOULD I START?  ·  START OR SIT', 72, 112)

  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 26px Outfit, sans-serif'
  ctx.fillText(`2026 Week ${input.week}  ·  ${input.scoring}  ·  10,000 sims`, 72, 156)

  ctx.fillStyle = '#182244'
  roundRect(ctx, 64, 180, 952, 128, 24)
  ctx.fill()
  ctx.strokeStyle = '#2A3A66'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = '#34d399'
  ctx.font = '700 52px Outfit, sans-serif'
  ctx.fillText(fitText(ctx, input.verdictLabel, 900), 88, 236)
  ctx.fillStyle = '#F4F7FF'
  ctx.font = '600 28px Outfit, sans-serif'
  const subtitle = wrapText(ctx, input.verdictSubtitle, 900)[0] ?? input.verdictSubtitle
  ctx.fillText(fitText(ctx, subtitle, 900), 88, 280)

  const photos = await Promise.all(
    input.players.map((player) =>
      loadCanvasPhoto({
        id: player.playerId,
        name: player.name,
        team: player.team,
        pos: (player.playerPos as Position) || (player.pos === 'D/ST' ? 'DST' : (player.pos as Position)),
      }),
    ),
  )

  input.players.forEach((player, index) => {
    const y0 = rowsTop + index * (rowH + rowGap)
    ctx.fillStyle = '#182244'
    roundRect(ctx, 64, y0, 952, rowH, 22)
    ctx.fill()

    const avatarSize = count === 2 ? 72 : count === 3 ? 60 : 52
    const avatarX = 84
    const avatarY = y0 + (count === 2 ? 22 : 14)
    const photo = photos[index]
    try {
      if (photo) drawAvatarImage(ctx, photo, player, avatarX, avatarY, avatarSize)
      else drawAvatarFallback(ctx, player, avatarX, avatarY, avatarSize)
    } catch {
      drawAvatarFallback(ctx, player, avatarX, avatarY, avatarSize)
    }

    const textX = avatarX + avatarSize + 16
    const nameY = y0 + (count === 2 ? 62 : count === 3 ? 52 : 46)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#00FFF9'
    ctx.font = `700 ${nameSize}px "IBM Plex Mono", monospace`
    ctx.fillText(`#${player.rank}`, textX, nameY)
    ctx.fillStyle = '#F4F7FF'
    ctx.font = `700 ${nameSize}px Outfit, sans-serif`
    ctx.fillText(fitText(ctx, player.name, 760), textX + 72, nameY)

    ctx.fillStyle = '#93A4C7'
    ctx.font = `500 ${metaSize}px Outfit, sans-serif`
    ctx.fillText(fitText(ctx, `${player.team} · ${player.pos}  ·  ${player.matchup}`, 760), textX + 72, nameY + 32)

    const barX = 96
    const barW = 888
    const barH = count === 2 ? 16 : 12
    const barY = y0 + rowH - (count === 2 ? 28 : 16) - barH
    const statsValueY = barY - 18
    const statsLabelY = statsValueY - (count === 2 ? 34 : 28)
    const columns = [
      { label: 'AVG', value: pts(player.avg), x: 96 },
      { label: 'FLOOR', value: pts(player.floor), x: 320 },
      { label: 'CEILING', value: pts(player.ceiling), x: 544 },
      { label: '#1 FINISH', value: `${(player.firstPlaceRate * 100).toFixed(1)}%`, x: 768 },
    ]
    columns.forEach((column) => {
      ctx.fillStyle = '#93A4C7'
      ctx.font = `600 ${statLabelSize}px Outfit, sans-serif`
      ctx.fillText(column.label, column.x, statsLabelY)
      ctx.fillStyle = '#00FFF9'
      ctx.font = `700 ${statValueSize}px "IBM Plex Mono", monospace`
      ctx.fillText(column.value, column.x, statsValueY)
    })

    ctx.fillStyle = '#0A122C'
    roundRect(ctx, barX, barY, barW, barH, barH / 2)
    ctx.fill()
    const floorX = barX + (player.floor / scaleMax) * barW
    const ceilW = Math.max(barH, ((player.ceiling - player.floor) / scaleMax) * barW)
    ctx.fillStyle = '#1d6d78'
    roundRect(ctx, floorX, barY, Math.min(ceilW, barX + barW - floorX), barH, barH / 2)
    ctx.fill()
    const medianX = barX + (((player.floor + player.ceiling) / 2) / scaleMax) * barW
    ctx.fillStyle = '#00FFF9'
    ctx.fillRect(Math.min(barX + barW - 3, Math.max(barX, medianX)), barY - 2, 3, barH + 4)
  })

  ctx.strokeStyle = '#2A3A66'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(72, 1208)
  ctx.lineTo(1008, 1208)
  ctx.stroke()

  ctx.fillStyle = '#93A4C7'
  ctx.font = '500 24px Outfit, sans-serif'
  ctx.fillText('Trust your gut and good luck 🤘', 72, 1254)
  ctx.fillStyle = '#00FFF9'
  ctx.font = '700 26px Outfit, sans-serif'
  ctx.fillText('fflineupsimulator.blaneware.com', 72, 1294)

  try {
    canvas.toDataURL('image/png')
  } catch {
    input.players.forEach((player, index) => {
      const y0 = rowsTop + index * (rowH + rowGap)
      const avatarSize = count === 2 ? 72 : count === 3 ? 60 : 52
      const avatarX = 84
      const avatarY = y0 + (count === 2 ? 22 : 14)
      ctx.fillStyle = '#182244'
      ctx.fillRect(avatarX - 2, avatarY - 2, avatarSize + 4, avatarSize + 4)
      drawAvatarFallback(ctx, player, avatarX, avatarY, avatarSize)
    })
  }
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
