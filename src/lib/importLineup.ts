import { PLAYERS } from '../data/players'
import { emptyLineup, firstOpenSlot, slotEligible, slotInstances } from './lineup'
import type { LineupMap, Player, ScoringSettings, SlotCounts } from './types'
import { presetSettings } from './scoring'

export interface ImportResult {
  source: string
  slots: SlotCounts
  scoring: ScoringSettings
  lineup: LineupMap
  unmatched: string[]
}

export interface ImportPayload {
  source: string
  slots?: SlotCounts
  scoring?: ScoringSettings
  starters: Player[]
  bench?: Player[]
}

export function scoringFromReceptions(rec: number | null | undefined, tePremium = false): ScoringSettings {
  const preset = rec == null ? 'ppr' : rec >= 0.9 ? 'ppr' : rec >= 0.25 ? 'half' : 'standard'
  const scoring = presetSettings(preset)
  scoring.tePremium = tePremium
  return scoring
}

export function fillImportedLineup(
  slots: SlotCounts,
  starters: Player[],
  extras: Player[] = [],
): LineupMap {
  const lineup = emptyLineup(slots)
  const used = new Set<string>()

  const place = (player: Player, preferOpen = true) => {
    if (used.has(player.id)) return
    const slotId = firstOpenSlot(lineup, player, slots)
    if (!slotId) return
    if (!preferOpen) return
    lineup[slotId] = player.id
    used.add(player.id)
  }

  for (const slot of slotInstances(slots)) {
    const pick = starters.find((player) => !used.has(player.id) && slotEligible(slot.type, player.pos))
    if (pick) {
      lineup[slot.id] = pick.id
      used.add(pick.id)
    }
  }

  for (const player of starters) place(player)
  for (const player of extras) place(player)
  return lineup
}

export function playersFromIds(ids: string[]): Player[] {
  return ids
    .map((id) => PLAYERS.find((player) => player.id === id))
    .filter((player): player is Player => Boolean(player))
}
