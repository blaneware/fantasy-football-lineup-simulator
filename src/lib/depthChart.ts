import { PLAYER_PHOTOS } from '../data/playerPhotos'
import { PLAYERS } from '../data/players'
import type { Player } from './types'

export interface DepthChartEntry {
  order: number
  position: string | null
}

const memoryDepth = new Map<string, DepthChartEntry>()
let revision = 0

export function depthChartRevision(): number {
  return revision
}

export function depthChartFor(playerId: string): DepthChartEntry | null {
  return memoryDepth.get(playerId) ?? null
}

export function recordDepthChartFromCatalog(
  catalog: Record<string, { depth_chart_order?: number | null; depth_chart_position?: string | null; player_id?: string }>,
): void {
  const bySleeper = new Map<string, Player>()
  for (const player of PLAYERS) {
    const sleeperId = PLAYER_PHOTOS[player.id]?.sleeperId
    if (sleeperId) bySleeper.set(sleeperId, player)
  }

  let changed = false
  for (const [id, remote] of Object.entries(catalog)) {
    const local = bySleeper.get(String(remote.player_id || id))
    if (!local || local.pos === 'DST') continue
    const order = Number(remote.depth_chart_order)
    if (!Number.isFinite(order) || order <= 0) continue
    const next: DepthChartEntry = {
      order,
      position: remote.depth_chart_position ?? null,
    }
    const current = memoryDepth.get(local.id)
    if (!current || current.order !== next.order || current.position !== next.position) {
      memoryDepth.set(local.id, next)
      changed = true
    }
  }
  if (changed) revision += 1
}

export function depthSortValue(player: Player, fallbackPoints: number): number {
  const listed = memoryDepth.get(player.id)?.order
  if (listed != null) return listed
  return 50 - fallbackPoints / 10
}
