import type { LineupMap, Player, Position, RosterPreset, SlotCounts, SlotInstance, SlotType } from './types'

export const SLOT_TYPES: SlotType[] = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'SF', 'K', 'DST']

export const SLOT_TYPE_LABELS: Record<SlotType, string> = {
  QB: 'QB',
  RB: 'RB',
  WR: 'WR',
  TE: 'TE',
  FLEX: 'FLEX',
  SF: 'SUPERFLEX',
  K: 'K',
  DST: 'D/ST',
}

export const SLOT_TYPE_HINTS: Record<SlotType, string> = {
  QB: 'Quarterback',
  RB: 'Running back',
  WR: 'Wide receiver',
  TE: 'Tight end',
  FLEX: 'RB / WR / TE',
  SF: 'QB / RB / WR / TE',
  K: 'Kicker',
  DST: 'Defense / special teams',
}

export const SLOT_LIMITS: Record<SlotType, { min: number; max: number }> = {
  QB: { min: 0, max: 3 },
  RB: { min: 0, max: 5 },
  WR: { min: 0, max: 6 },
  TE: { min: 0, max: 3 },
  FLEX: { min: 0, max: 4 },
  SF: { min: 0, max: 2 },
  K: { min: 0, max: 2 },
  DST: { min: 0, max: 2 },
}

export const ROSTER_PRESETS: Record<Exclude<RosterPreset, 'custom'>, SlotCounts> = {
  standard: { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1, SF: 0, K: 1, DST: 1 },
  threeWr: { QB: 1, RB: 2, WR: 3, TE: 1, FLEX: 1, SF: 0, K: 1, DST: 1 },
  twoFlex: { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 2, SF: 0, K: 1, DST: 1 },
  superflex: { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1, SF: 1, K: 1, DST: 1 },
}

export const DEFAULT_SLOTS: SlotCounts = { ...ROSTER_PRESETS.standard }

export function clampSlots(slots: SlotCounts): SlotCounts {
  const next = { ...DEFAULT_SLOTS }
  for (const type of SLOT_TYPES) {
    const { min, max } = SLOT_LIMITS[type]
    const value = Number.isFinite(slots[type]) ? Math.round(slots[type]) : DEFAULT_SLOTS[type]
    next[type] = Math.min(max, Math.max(min, value))
  }
  if (slotTotal(next) === 0) return { ...DEFAULT_SLOTS }
  return next
}

export function slotTotal(slots: SlotCounts): number {
  return SLOT_TYPES.reduce((sum, type) => sum + slots[type], 0)
}

export function detectPreset(slots: SlotCounts): RosterPreset {
  for (const [name, preset] of Object.entries(ROSTER_PRESETS) as [Exclude<RosterPreset, 'custom'>, SlotCounts][]) {
    if (SLOT_TYPES.every((type) => preset[type] === slots[type])) return name
  }
  return 'custom'
}

export function slotInstances(slots: SlotCounts): SlotInstance[] {
  const instances: SlotInstance[] = []
  for (const type of SLOT_TYPES) {
    for (let index = 1; index <= slots[type]; index += 1) {
      const multi = slots[type] > 1
      const base = type === 'SF' ? 'SUPERFLEX' : type === 'DST' ? 'D/ST' : type
      instances.push({
        id: `${type}${index}`,
        type,
        index,
        label: multi ? `${base} ${index}` : base,
      })
    }
  }
  return instances
}

export function emptyLineup(slots: SlotCounts = DEFAULT_SLOTS): LineupMap {
  return Object.fromEntries(slotInstances(slots).map((slot) => [slot.id, null]))
}

export function slotEligible(type: SlotType, pos: Position): boolean {
  if (type === 'FLEX') return pos === 'RB' || pos === 'WR' || pos === 'TE'
  if (type === 'SF') return pos === 'QB' || pos === 'RB' || pos === 'WR' || pos === 'TE'
  return type === pos
}

export function lineupPlayerIds(lineup: LineupMap, slots: SlotCounts): string[] {
  return slotInstances(slots)
    .map((slot) => lineup[slot.id])
    .filter((id): id is string => Boolean(id))
}

export function findSlotForPlayer(lineup: LineupMap, playerId: string, slots: SlotCounts): string | null {
  for (const slot of slotInstances(slots)) {
    if (lineup[slot.id] === playerId) return slot.id
  }
  return null
}

export function firstOpenSlot(lineup: LineupMap, player: Player, slots: SlotCounts): string | null {
  for (const slot of slotInstances(slots)) {
    if (!lineup[slot.id] && slotEligible(slot.type, player.pos)) return slot.id
  }
  return null
}

export function remapLineup(lineup: LineupMap, nextSlots: SlotCounts): LineupMap {
  const next = emptyLineup(nextSlots)
  const used = new Set<string>()
  const previous = Object.entries(lineup)

  for (const slot of slotInstances(nextSlots)) {
    const kept = lineup[slot.id]
    if (kept && !used.has(kept)) {
      next[slot.id] = kept
      used.add(kept)
    }
  }

  for (const slot of slotInstances(nextSlots)) {
    if (next[slot.id]) continue
    const leftover = previous.find(([id, playerId]) => {
      if (!playerId || used.has(playerId)) return false
      const type = id.replace(/\d+$/, '') as SlotType
      return type === slot.type
    })
    if (leftover?.[1]) {
      next[slot.id] = leftover[1]
      used.add(leftover[1])
    }
  }

  return next
}

export function encodeSlots(slots: SlotCounts): string {
  return SLOT_TYPES.map((type) => slots[type]).join('-')
}

export function decodeSlots(raw: string | null): SlotCounts | null {
  if (!raw) return null
  const parts = raw.split('-').map((part) => Number(part))
  if (parts.length !== SLOT_TYPES.length || parts.some((part) => !Number.isFinite(part))) return null
  const slots = { ...DEFAULT_SLOTS }
  SLOT_TYPES.forEach((type, index) => {
    slots[type] = parts[index]
  })
  return clampSlots(slots)
}

export function encodeLineup(lineup: LineupMap, slots: SlotCounts): string {
  return slotInstances(slots)
    .map((slot) => lineup[slot.id] ?? '-')
    .join('.')
}

export function decodeLineup(raw: string | null, slots: SlotCounts): LineupMap {
  const lineup = emptyLineup(slots)
  if (!raw) return lineup
  const parts = raw.split('.')
  slotInstances(slots).forEach((slot, index) => {
    const value = parts[index]
    lineup[slot.id] = value && value !== '-' ? value : null
  })
  return lineup
}

export function rosterSummary(slots: SlotCounts): string {
  return SLOT_TYPES.filter((type) => slots[type] > 0)
    .map((type) => `${slots[type]} ${SLOT_TYPE_LABELS[type]}`)
    .join(' · ')
}
