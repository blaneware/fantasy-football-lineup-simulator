import { monetization } from '../config/monetization'
import { DEFAULT_SLOTS, decodeLineup, decodeSlots, emptyLineup, encodeLineup, encodeSlots, remapLineup } from './lineup'
import { clampRegularWeek, hubCurrentWeek } from './nflSchedule'
import { presetSettings } from './scoring'
import type { AppState, ScoringSettings } from './types'

const STORAGE_KEY = 'lineup-lab-2026-v1'

export function defaultWeek(): number {
  return hubCurrentWeek()
}

export function clampWeek(value: number): number {
  if (!Number.isFinite(value)) return defaultWeek()
  return clampRegularWeek(value)
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  if (nav.standalone === true) return true
  try {
    return window.matchMedia('(display-mode: standalone)').matches
  } catch {
    return false
  }
}

export function urlHasExplicitWeek(search = typeof window === 'undefined' ? '' : window.location.search): boolean {
  if (isStandaloneApp()) return false
  return new URLSearchParams(search).has('w')
}

function parseScoring(params: URLSearchParams, fallback: ScoringSettings): ScoringSettings {
  const preset = params.get('sc')
  if (preset === 'ppr' || preset === 'half' || preset === 'standard') {
    const next = presetSettings(preset)
    next.tePremium = params.get('te') === '1'
    return next
  }
  if (preset === 'custom' || params.has('py')) {
    return {
      ...fallback,
      preset: 'custom',
      passYd: num(params.get('py'), fallback.passYd),
      passTD: num(params.get('ptd'), fallback.passTD),
      passINT: num(params.get('pint'), fallback.passINT),
      rushYd: num(params.get('ry'), fallback.rushYd),
      rushTD: num(params.get('rtd'), fallback.rushTD),
      recYd: num(params.get('recy'), fallback.recYd),
      recTD: num(params.get('rectd'), fallback.recTD),
      rec: num(params.get('rec'), fallback.rec),
      tePremium: params.get('te') === '1',
      fum: num(params.get('fum'), fallback.fum),
    }
  }
  return fallback
}

function num(raw: string | null, fallback: number): number {
  if (raw == null || raw === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

function readStorage(): Partial<AppState> | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as Partial<AppState>
  } catch {
    return null
  }
}

export function loadState(): AppState {
  const stored = readStorage()
  const params = new URLSearchParams(window.location.search)
  const slots = decodeSlots(params.get('slots')) ?? stored?.slots ?? DEFAULT_SLOTS
  const scoring = parseScoring(params, stored?.scoring ?? presetSettings('ppr'))
  const week = urlHasExplicitWeek() ? clampWeek(Number(params.get('w'))) : defaultWeek()
  const lineup = params.has('l')
    ? decodeLineup(params.get('l'), slots)
    : remapLineup(stored?.lineup ?? emptyLineup(slots), slots)
  const opponent = params.has('o')
    ? decodeLineup(params.get('o'), slots)
    : remapLineup(stored?.opponent ?? emptyLineup(slots), slots)

  return { week, slots, scoring, lineup, opponent }
}

export function saveState(state: AppState, options: { persistWeek?: boolean } = {}): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  const params = new URLSearchParams()
  if (options.persistWeek || urlHasExplicitWeek()) params.set('w', String(state.week))
  params.set('sc', state.scoring.preset)
  params.set('slots', encodeSlots(state.slots))
  if (state.scoring.tePremium) params.set('te', '1')
  if (state.scoring.preset === 'custom') {
    params.set('py', String(state.scoring.passYd))
    params.set('ptd', String(state.scoring.passTD))
    params.set('pint', String(state.scoring.passINT))
    params.set('ry', String(state.scoring.rushYd))
    params.set('rtd', String(state.scoring.rushTD))
    params.set('recy', String(state.scoring.recYd))
    params.set('rectd', String(state.scoring.recTD))
    params.set('rec', String(state.scoring.rec))
    params.set('fum', String(state.scoring.fum))
  }
  params.set('l', encodeLineup(state.lineup, state.slots))
  if (Object.values(state.opponent).some(Boolean)) {
    params.set('o', encodeLineup(state.opponent, state.slots))
  }
  const preview = new URLSearchParams(window.location.search).get(monetization.supportPopup.previewParam)
  if (preview) params.set(monetization.supportPopup.previewParam, preview)
  const next = `${window.location.pathname}?${params.toString()}`
  window.history.replaceState(null, '', next)
}

export function shareUrl(state: AppState): string {
  saveState(state, { persistWeek: true })
  return window.location.href
}
