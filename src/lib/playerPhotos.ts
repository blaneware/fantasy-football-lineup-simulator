import { PLAYER_PHOTOS } from '../data/playerPhotos'
import { TEAMS } from '../data/teams'
import type { Player } from './types'

export type PhotoPlayer = Pick<Player, 'id' | 'name' | 'team' | 'pos'>

const ESPN_LOGO_ABBR: Record<string, string> = {
  WAS: 'wsh',
}

export function espnLogoAbbr(team: string): string {
  return ESPN_LOGO_ABBR[team] ?? team.toLowerCase()
}

export function espnHeadshotUrl(espnId: string): string {
  return `https://a.espncdn.com/i/headshots/nfl/players/full/${espnId}.png`
}

export function sleeperHeadshotUrl(sleeperId: string): string {
  return `https://sleepercdn.com/content/nfl/players/thumb/${sleeperId}.jpg`
}

export function dstLogoUrl(team: string): string {
  return `https://a.espncdn.com/i/teamlogos/nfl/500/${espnLogoAbbr(team)}.png`
}

export function photoSources(player: PhotoPlayer): string[] {
  if (player.pos === 'DST') {
    return [dstLogoUrl(player.team)]
  }
  const ids = PLAYER_PHOTOS[player.id]
  const urls: string[] = []
  if (ids?.espnId) urls.push(espnHeadshotUrl(ids.espnId))
  if (ids?.sleeperId) urls.push(sleeperHeadshotUrl(ids.sleeperId))
  return urls
}

export function playerInitials(player: PhotoPlayer): string {
  if (player.pos === 'DST') return player.team
  const parts = player.name
    .replace(/\b(jr|sr|ii|iii|iv|v)\.?$/i, '')
    .replace(/[^A-Za-z0-9' .-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return player.pos
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export function fallbackColors(team: string): { background: string; color: string } {
  const info = TEAMS[team]
  return {
    background: info?.color ?? '#182244',
    color: '#F4F7FF',
  }
}

export function loadCanvasPhoto(player: PhotoPlayer): Promise<HTMLImageElement | null> {
  const urls = photoSources(player)
  return loadFirstImage(urls)
}

function loadFirstImage(urls: string[]): Promise<HTMLImageElement | null> {
  if (urls.length === 0) return Promise.resolve(null)
  const [first, ...rest] = urls
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => {
      void loadFirstImage(rest).then(resolve)
    }
    img.src = first
  })
}
