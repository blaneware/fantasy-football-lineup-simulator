import { SLOT_LIMITS } from './lineup'
import { hintPos, hintTeam, matchOcrName, teamFromText, type OcrMatchHints } from './rosterOcrMatch'
import type { Player, Position, SlotCounts } from './types'

const HEADER_LINE = /^(starters?|bench|roster|lineup|players?|my team|fantasy|football|espn|yahoo|sleeper|week\s*\d+|matchup|proj(?:ection)?s?|stats?|edit starters|edit bench|score|quick lineup|matchup stats|league|chat|home|team)$/i

const NOISE_LINE = /^(?:\d{1,2}:\d{2}|lte|5g|messages?|indoor|snow|wind|in red zone|on field|ques|round\s+\d.*)$/i

const UI_WORDS = new Set([
  'home', 'matchup', 'team', 'players', 'league', 'chat', 'roster', 'score', 'starters',
  'bench', 'edit', 'quick', 'lineup', 'stats', 'messages', 'message', 'indoor', 'snow',
  'wind', 'field', 'red', 'zone', 'proj', 'projection', 'projections', 'week', 'round',
])

const SLOT_TOKENS = new Set([
  'qb', 'rb', 'wr', 'te', 'k', 'pk', 'def', 'dst', 'd/st', 'flex', 'w/r/t', 'w/r', 'w/t',
  'superflex', 'sflex', 'sf', 'op', 'bn', 'bench', 'be', 'ir', 'util',
])

const INJURY_TOKENS = new Set([
  'q', 'o', 'out', 'd', 'dtd', 'ir', 'pup', 'sus', 'susp', 'na', 'bye', 'p', 'prob',
  'questionable', 'doubtful', 'active', 'inactive', 'ques',
])

const TEAM_IDS = new Set([
  'ari', 'atl', 'bal', 'buf', 'car', 'chi', 'cin', 'cle', 'dal', 'den', 'det', 'gb', 'hou',
  'ind', 'jax', 'jac', 'kc', 'lv', 'lac', 'lar', 'la', 'mia', 'min', 'ne', 'no', 'nyg', 'nyj',
  'phi', 'pit', 'sf', 'sea', 'tb', 'ten', 'was', 'wsh',
])

export interface OcrWordBox {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
  confidence: number
}

export interface OcrMatch {
  id: string
  player: Player | null
  rawLine: string
  confidence: number
  slotHint?: string
  bench: boolean
  candidates: Player[]
  unmatchedName?: string
}

export interface OcrRosterParse {
  text: string
  matched: Player[]
  matches: OcrMatch[]
  unmatched: string[]
  unmatchedLines: string[]
  layout: 'single' | 'h2h'
  columnNote?: string
  benchCount: number
  starterCount: number
}

export interface OcrProgress {
  status: string
  progress: number
}

interface ParsedRow {
  raw: string
  name: string
  pos: Position | null
  team: string | null
  slot: string | null
  bench: boolean
  dst: boolean
}

interface PreprocessPass {
  canvas: HTMLCanvasElement
  kind: 'gentle' | 'threshold'
}

export function cleanOcrRosterText(raw: string): string {
  return raw
    .replace(/[|]/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line && !HEADER_LINE.test(line))
    .join('\n')
}

function isNoiseLine(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return true
  if (HEADER_LINE.test(trimmed) || NOISE_LINE.test(trimmed)) return true
  if (/^\d+%\s*rost/i.test(trimmed) || /rost\s*\|\s*\d+%\s*start/i.test(trimmed)) return true
  if (/^(sun|mon|tue|wed|thu|fri|sat)\b/i.test(trimmed)) return true
  if (/^\d{1,2}:\d{2}\s*(am|pm)?/i.test(trimmed)) return true
  if (/^(vs\.?|@|at)\s+/i.test(trimmed)) return true
  if (/in red zone|on field/i.test(trimmed)) return true
  if (/beaver|nugge/i.test(trimmed)) return true
  if (/fri\d{0,2}:\d{2}|sun\s*\d|thu\s*\d/i.test(trimmed) && !/[A-Za-z]\.\s*[A-Za-z]{3,}/.test(trimmed)) return true
  const tokens = trimmed.toLowerCase().split(/\s+/)
  if (tokens.length <= 4 && tokens.every((token) => UI_WORDS.has(token.replace(/[^a-z]/g, '')))) return true
  return false
}

function stripOpponentTags(line: string): string {
  return line
    .replace(/(^|\s)(?:vs\.?|@|at)\s*[A-Za-z.]{2,12}\b/gi, ' ')
    .replace(/\b(?:sun|mon|tue|wed|thu|fri|sat)\b.*$/i, ' ')
    .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/gi, ' ')
    .replace(/\(\d+(?:st|nd|rd|th)\)/gi, ' ')
    .replace(/\b\d+%\s*(?:rost|start)\b/gi, ' ')
}

function cleanToken(token: string): string {
  return token.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9./'-]+$/g, '')
}

function slotFromToken(token: string): string | null {
  if (/^[A-Za-z]\.$/.test(token)) return null
  const value = token.toLowerCase().replace(/[^a-z/]/g, '')
  if (!SLOT_TOKENS.has(value) && !SLOT_TOKENS.has(token.toLowerCase())) return null
  if (value === 'be' || value === 'bn' || value === 'bench' || value === 'ir') return value.toUpperCase()
  if (value === 'flex' || value === 'w/r/t' || value === 'w/r' || value === 'w/t') return 'FLEX'
  if (value === 'd/st' || value === 'dst' || value === 'def') return 'DST'
  return value.toUpperCase()
}

function abbreviatedFromLine(line: string): string | null {
  const match = line.match(/\b([A-Za-z])\.\s*([A-Za-z][A-Za-z'’.-]*(?:\s+(?:St\.?|[A-Za-z][A-Za-z'’.-]*)){0,2})/)
    ?? line.match(/\b([A-Za-z])\.([A-Za-z][A-Za-z'’.-]*)/)
  if (!match) return null
  const last = match[2]
    .replace(/\b(QB|RB|WR|TE|K|PK|DEF|DST|D\/ST|FLEX|BE|BN|IR)\b/gi, '')
    .replace(/\b(ARI|ATL|BAL|BUF|CAR|CHI|CIN|CLE|DAL|DEN|DET|GB|HOU|IND|JAX|JAC|KC|LV|LAC|LAR|LA|MIA|MIN|NE|NO|NYG|NYJ|PHI|PIT|SF|SEA|TB|TEN|WAS|WSH)\b/gi, '')
    .trim()
  if (!last) return null
  return `${match[1].toUpperCase()}. ${last}`.replace(/\s+/g, ' ').trim()
}

function extractNameCandidate(line: string): ParsedRow | null {
  const raw = line.replace(/\s+/g, ' ').trim()
  if (!raw || isNoiseLine(raw)) return null
  const stripped = stripOpponentTags(raw)
  const dstMatch = stripped.match(/^(?:(?:QB|RB|WR|TE|FLEX|K|DEF|DST|D\/ST|BE|BN)\s+)?([A-Za-z0-9.' ]{2,22}?)\s+(?:D\/ST|DST|DEF)\b/i)
  if (dstMatch && stripped.split(/\s+/).length <= 6) {
    const label = dstMatch[1].replace(/\b(qb|rb|wr|te|flex|be|bn|k)\b/gi, ' ').trim()
    if (label && !/^(vs|at|opponent|defense)$/i.test(label)) {
      return {
        raw,
        name: `${label} D/ST`,
        pos: 'DST',
        team: hintTeam(label) ?? teamFromText(label),
        slot: 'DST',
        bench: /\b(BE|BN|BENCH|IR)\b/i.test(raw),
        dst: true,
      }
    }
  }

  const tokens = stripped.split(/\s+/).map(cleanToken).filter(Boolean)
  if (tokens.length === 0) return null

  let pos: Position | null = null
  let team: string | null = null
  let slot: string | null = null
  let bench = false
  const nameParts: string[] = []

  for (const token of tokens) {
    const lower = token.toLowerCase().replace(/[^a-z0-9/]/g, '')
    if (!lower) continue
    const slotHit = slotFromToken(token)
    if (slotHit) {
      slot = slot ?? slotHit
      if (slotHit === 'BE' || slotHit === 'BN' || slotHit === 'BENCH' || slotHit === 'IR') bench = true
      const hinted = hintPos(token)
      if (hinted && hinted !== 'DST') pos = pos ?? hinted
      if (hinted === 'DST') pos = 'DST'
      continue
    }
    if (TEAM_IDS.has(lower)) {
      team = hintTeam(token)
      continue
    }
    if (INJURY_TOKENS.has(lower) || UI_WORDS.has(lower) || lower === 'defense' || lower === 'opponent') continue
    if (/^[@vs]+$/i.test(token) || /^week\d+$/i.test(token)) continue
    if (/^\d+(\.\d+)?$/.test(token)) continue
    if (/^(vs|@|at)/i.test(token)) continue
    if (lower.length <= 2 && !/^[A-Za-z]\.?$/.test(token) && !/^[A-Za-z]\.[A-Za-z]\.?$/.test(token)) continue
    nameParts.push(token)
  }

  const abbreviatedName = abbreviatedFromLine(stripped)
  const name = (abbreviatedName ?? nameParts.join(' ')).replace(/\s+/g, ' ').trim()
  if (!name && (pos === 'DST' || slot === 'DST') && team) {
    return { raw, name: `${team} DEF`, pos: 'DST', team, slot: 'DST', bench, dst: true }
  }
  if (!name) return null
  if (name.length <= 2 && !/^[A-Za-z]\.?$/.test(name)) return null
  if (/^(rost|start|score)$/i.test(name)) return null

  const abbreviated = Boolean(abbreviatedName) || /^[A-Za-z]\.?\s+[A-Za-z]/.test(name)
  const looksLikeName = abbreviated || /[A-Za-z]{3,}/.test(name)
  if (!looksLikeName) return null
  if (!abbreviated && nameParts.length === 1 && nameParts[0].length <= 4 && !pos && !slot) return null
  if (!abbreviated && !pos && !slot && !team && nameParts.length < 2) return null
  if (!abbreviated && nameParts.length > 4) return null
  if (!abbreviated && /^(start|sit|over)\b/i.test(name)) return null

  return { raw, name, pos, team, slot, bench, dst: pos === 'DST' }
}

function sectionBenchState(line: string, current: boolean): boolean {
  if (/edit\s*bench|^\s*bench\b/i.test(line)) return true
  if (/edit\s*starters|^\s*starters\b/i.test(line)) return false
  return current
}

function splitHeadToHeadLine(line: string): { line: string; h2h: boolean } {
  const slots = [...line.matchAll(/\b(QB|RB|WR|TE|FLEX|K|DEF|DST|D\/ST)\b/gi)]
  if (slots.length >= 2 && (slots[1].index ?? 0) > 4) {
    const after = line.slice((slots[1].index ?? 0) + slots[1][0].length).trim()
    if (/[A-Za-z]{3,}/.test(after) || /\b[A-Za-z]\.\s*[A-Za-z]/.test(after)) {
      return { line: line.slice(0, slots[1].index).trim(), h2h: true }
    }
  }
  return { line, h2h: false }
}

function rowsFromText(text: string): ParsedRow[] {
  const rows: ParsedRow[] = []
  let benchSection = false
  const lines = text.split(/\r?\n/).map((line) => splitHeadToHeadLine(line.replace(/\s+/g, ' ').trim()).line).filter(Boolean)
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    benchSection = sectionBenchState(line, benchSection)
    if (isNoiseLine(line) && !/d\/st|dst/i.test(line)) continue
    const parsed = extractNameCandidate(line)
    if (!parsed) {
      const previous = rows[rows.length - 1]
      if (previous) {
        const nextPos = line.split(/\s+/).map((token) => hintPos(cleanToken(token))).find(Boolean) ?? null
        const nextTeam = teamFromText(stripOpponentTags(line))
        if (nextPos && !previous.pos) previous.pos = nextPos
        if (nextTeam && !previous.team) previous.team = nextTeam
        if (/\b(BE|BN|BENCH|IR)\b/i.test(line)) previous.bench = true
      }
      continue
    }
    parsed.bench = parsed.bench || benchSection || parsed.slot === 'BE' || parsed.slot === 'BN' || parsed.slot === 'IR'
    if (!parsed.pos || !parsed.team) {
      const next = lines[i + 1] ?? ''
      if (next && !extractNameCandidate(next)) {
        const nextPos = next.split(/\s+/).map((token) => hintPos(cleanToken(token))).find(Boolean) ?? null
        const nextTeam = teamFromText(stripOpponentTags(next))
        if (nextPos && !parsed.pos) parsed.pos = nextPos
        if (nextTeam && !parsed.team) parsed.team = nextTeam
      }
    }
    rows.push(parsed)
  }
  return rows
}

function rowsFromWords(words: OcrWordBox[], imageWidth: number): { rows: ParsedRow[]; layout: 'single' | 'h2h'; columnNote?: string } {
  if (words.length === 0) return { rows: [], layout: 'single' }
  const usable = words.filter((word) => word.y0 > 8 && word.text.trim())
  const layout = detectHeadToHead(usable, imageWidth)
  const scoped = layout.splitX == null ? usable : usable.filter((word) => (word.x0 + word.x1) / 2 <= layout.splitX!)
  const heights = scoped.map((word) => Math.max(8, word.y1 - word.y0)).sort((a, b) => a - b)
  const medianHeight = heights[Math.floor(heights.length / 2)] || 16
  const sorted = [...scoped].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
  const groups: OcrWordBox[][] = []
  for (const word of sorted) {
    const group = groups[groups.length - 1]
    if (!group) {
      groups.push([word])
      continue
    }
    const groupMid = group.reduce((sum, item) => sum + (item.y0 + item.y1) / 2, 0) / group.length
    const wordMid = (word.y0 + word.y1) / 2
    if (Math.abs(wordMid - groupMid) <= medianHeight * 0.7) group.push(word)
    else groups.push([word])
  }

  const splitLines = groups.map((group) => group.sort((a, b) => a.x0 - b.x0).map((word) => word.text).join(' '))
  const h2hLines = splitLines.filter((line) => splitHeadToHeadLine(line).h2h).length
  const layoutKind = layout.splitX != null || h2hLines >= 3
  return {
    rows: rowsFromText(splitLines.join('\n')),
    layout: layoutKind ? 'h2h' : 'single',
    columnNote: layoutKind ? 'Head-to-head screenshot detected. Using the left column as Your Team.' : undefined,
  }
}

function detectHeadToHead(words: OcrWordBox[], imageWidth: number): { splitX: number | null } {
  if (imageWidth < 200 || words.length < 12) return { splitX: null }
  const mid = imageWidth / 2
  const left = words.filter((word) => (word.x0 + word.x1) / 2 < mid * 0.86)
  const right = words.filter((word) => (word.x0 + word.x1) / 2 > mid * 1.14)
  const leftNames = left.filter((word) => /[A-Za-z]{3,}/.test(word.text) && !/^\d/.test(word.text))
  const rightNames = right.filter((word) => /[A-Za-z]{3,}/.test(word.text) && !/^\d/.test(word.text))
  const leftSlots = left.filter((word) => slotFromToken(word.text)).length
  const rightSlots = right.filter((word) => slotFromToken(word.text)).length
  if (leftNames.length >= 6 && rightNames.length >= 6 && leftSlots >= 3 && rightSlots >= 3) {
    return { splitX: mid }
  }
  return { splitX: null }
}

function matchRows(rows: ParsedRow[]): { matches: OcrMatch[]; unmatched: string[]; unmatchedLines: string[] } {
  const matches: OcrMatch[] = []
  const unmatched: string[] = []
  const unmatchedLines: string[] = []
  const used = new Set<string>()

  for (const row of rows) {
    const hints: OcrMatchHints = { team: row.team, pos: row.pos, slot: row.slot }
    const result = matchOcrName(row.name, hints)
    if (result.ambiguous && result.candidates.length > 0) {
      matches.push({
        id: `amb-${row.raw}-${matches.length}`,
        player: null,
        rawLine: row.raw,
        confidence: 0.45,
        slotHint: row.slot ?? row.pos ?? undefined,
        bench: row.bench,
        candidates: result.candidates.filter((player) => !used.has(player.id)),
        unmatchedName: row.name,
      })
      unmatched.push(row.name)
      unmatchedLines.push(row.raw)
      continue
    }
    if (result.player && !used.has(result.player.id)) {
      if (row.pos && result.player.pos !== row.pos && row.pos !== 'DST' && row.slot !== 'FLEX' && result.confidence < 0.9) {
        unmatched.push(row.name)
        unmatchedLines.push(row.raw)
        continue
      }
      used.add(result.player.id)
      matches.push({
        id: result.player.id,
        player: result.player,
        rawLine: row.raw,
        confidence: result.confidence,
        slotHint: row.slot ?? row.pos ?? undefined,
        bench: row.bench,
        candidates: [result.player],
      })
      continue
    }
    if (result.player && used.has(result.player.id)) continue
    unmatched.push(row.name)
    unmatchedLines.push(row.raw)
  }

  return { matches, unmatched, unmatchedLines }
}

export function parseOcrRosterText(raw: string, words?: OcrWordBox[], imageWidth = 0): OcrRosterParse {
  const text = cleanOcrRosterText(raw)
  const structured = words && words.length > 0 ? rowsFromWords(words, imageWidth) : { rows: rowsFromText(text), layout: 'single' as const }
  const rows = structured.rows.length > 0 ? structured.rows : rowsFromText(text)
  const { matches, unmatched, unmatchedLines } = matchRows(rows)
  const matched = matches.map((row) => row.player).filter((player): player is Player => Boolean(player))
  return {
    text,
    matched,
    matches,
    unmatched,
    unmatchedLines,
    layout: structured.layout,
    columnNote: structured.columnNote,
    benchCount: matches.filter((row) => row.bench).length,
    starterCount: matches.filter((row) => !row.bench).length,
  }
}

export function mergeOcrParses(parts: OcrRosterParse[]): OcrRosterParse {
  const matches: OcrMatch[] = []
  const used = new Map<string, number>()
  const unmatched: string[] = []
  const unmatchedLines: string[] = []
  const texts: string[] = []
  let layout: 'single' | 'h2h' = 'single'
  let columnNote: string | undefined

  for (const part of parts) {
    texts.push(part.text)
    if (part.layout === 'h2h') layout = 'h2h'
    if (part.columnNote) columnNote = part.columnNote
    for (const match of part.matches) {
      const key = match.player?.id ?? match.id
      const existingIndex = used.get(key)
      if (existingIndex != null) {
        const existing = matches[existingIndex]
        if (existing.bench && !match.bench) matches[existingIndex] = match
        continue
      }
      used.set(key, matches.length)
      matches.push(match)
    }
    unmatched.push(...part.unmatched)
    unmatchedLines.push(...part.unmatchedLines)
  }

  const matched = matches.map((row) => row.player).filter((player): player is Player => Boolean(player))
  return {
    text: texts.filter(Boolean).join('\n\n'),
    matched,
    matches,
    unmatched: [...new Set(unmatched)],
    unmatchedLines: [...new Set(unmatchedLines)],
    layout,
    columnNote,
    benchCount: matches.filter((row) => row.bench).length,
    starterCount: matches.filter((row) => !row.bench).length,
  }
}

export function slotsForImportedPlayers(slots: SlotCounts, players: Player[]): SlotCounts {
  const next = { ...slots }
  const skill = players.filter((player) => player.pos === 'RB' || player.pos === 'WR' || player.pos === 'TE').length
  const dedicated = next.RB + next.WR + next.TE
  const flexNeeded = Math.max(0, skill - dedicated)
  next.FLEX = Math.min(SLOT_LIMITS.FLEX.max, Math.max(next.FLEX, flexNeeded))
  const qbs = players.filter((player) => player.pos === 'QB').length
  if (qbs > next.QB + next.SF) next.SF = Math.min(SLOT_LIMITS.SF.max, Math.max(next.SF, qbs - next.QB))
  return next
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read that image.'))
    }
    image.src = url
  })
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))
  return sorted[index]
}

function sampleBackgroundLuma(data: Uint8ClampedArray, width: number, height: number): number {
  const samples: number[] = []
  const push = (x: number, y: number) => {
    const i = (y * width + x) * 4
    samples.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
  }
  const stepX = Math.max(1, Math.floor(width / 40))
  const stepY = Math.max(1, Math.floor(height / 60))
  for (let x = 0; x < width; x += stepX) {
    push(x, 1)
    push(x, Math.max(0, height - 2))
    push(x, Math.min(height - 1, Math.floor(height * 0.08)))
  }
  for (let y = 0; y < height; y += stepY) {
    push(1, y)
    push(Math.max(0, width - 2), y)
  }
  return percentile(samples, 0.5)
}

function otsuThreshold(data: Uint8ClampedArray): number {
  const hist = new Array<number>(256).fill(0)
  for (let i = 0; i < data.length; i += 4) hist[data[i]] += 1
  const total = data.length / 4
  let sum = 0
  for (let i = 0; i < 256; i += 1) sum += i * hist[i]
  let sumB = 0
  let wB = 0
  let max = 0
  let threshold = 140
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t]
    if (wB === 0) continue
    const wF = total - wB
    if (wF === 0) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) * (mB - mF)
    if (between > max) {
      max = between
      threshold = t
    }
  }
  return threshold
}

function drawScaled(image: HTMLImageElement): HTMLCanvasElement {
  const minWidth = 1600
  const maxWidth = 2200
  let scale = 1
  if (image.width < minWidth) scale = minWidth / Math.max(image.width, 1)
  if (image.width * scale > maxWidth) scale = maxWidth / Math.max(image.width, 1)
  if (image.width > maxWidth) scale = maxWidth / image.width
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Could not prepare that screenshot.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

function applyGentlePass(source: HTMLCanvasElement, dark: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Could not prepare that screenshot.')
  ctx.drawImage(source, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = pixels.data
  const lumas: number[] = []
  for (let i = 0; i < data.length; i += 4) {
    let gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    if (dark) gray = 255 - gray
    data[i] = gray
    data[i + 1] = gray
    data[i + 2] = gray
    lumas.push(gray)
  }
  const low = percentile(lumas, 0.02)
  const high = Math.max(low + 1, percentile(lumas, 0.98))
  for (let i = 0; i < data.length; i += 4) {
    const stretched = Math.max(0, Math.min(255, ((data[i] - low) / (high - low)) * 255))
    data[i] = stretched
    data[i + 1] = stretched
    data[i + 2] = stretched
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

function applyThresholdPass(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Could not prepare that screenshot.')
  ctx.drawImage(source, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = pixels.data
  const threshold = otsuThreshold(data)
  const low = Math.max(0, threshold - 18)
  const high = Math.min(255, threshold + 18)
  for (let i = 0; i < data.length; i += 4) {
    const value = data[i]
    const next = value <= low ? 0 : value >= high ? 255 : Math.round(((value - low) / Math.max(1, high - low)) * 255)
    data[i] = next
    data[i + 1] = next
    data[i + 2] = next
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

export async function preprocessRosterImage(file: Blob): Promise<HTMLCanvasElement> {
  const image = await loadImage(file)
  const scaled = drawScaled(image)
  const ctx = scaled.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Could not prepare that screenshot.')
  const pixels = ctx.getImageData(0, 0, scaled.width, scaled.height)
  const dark = sampleBackgroundLuma(pixels.data, scaled.width, scaled.height) < 128
  return applyGentlePass(scaled, dark)
}

async function preprocessPasses(file: Blob): Promise<{ passes: PreprocessPass[]; dark: boolean }> {
  const image = await loadImage(file)
  const scaled = drawScaled(image)
  const ctx = scaled.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Could not prepare that screenshot.')
  const pixels = ctx.getImageData(0, 0, scaled.width, scaled.height)
  const dark = sampleBackgroundLuma(pixels.data, scaled.width, scaled.height) < 128
  const gentle = applyGentlePass(scaled, dark)
  return {
    dark,
    passes: [
      { canvas: gentle, kind: 'gentle' },
      { canvas: applyThresholdPass(gentle), kind: 'threshold' },
    ],
  }
}

function cropCanvas(source: HTMLCanvasElement, widthRatio: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * widthRatio))
  canvas.height = source.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not prepare that screenshot.')
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function loadTesseract() {
  const mod = await import('tesseract.js')
  const api = ('createWorker' in mod ? mod : (mod as { default: typeof mod }).default) as typeof mod
  if (typeof api.createWorker !== 'function') {
    throw new Error('OCR engine failed to load.')
  }
  return api
}

function collectWords(data: { blocks?: Array<{ paragraphs?: Array<{ lines?: Array<{ words?: Array<{ text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }> }> }> }> | null }): OcrWordBox[] {
  const words: OcrWordBox[] = []
  for (const block of data.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        for (const word of line.words ?? []) {
          if (!word.text?.trim()) continue
          words.push({
            text: word.text,
            x0: word.bbox.x0,
            y0: word.bbox.y0,
            x1: word.bbox.x1,
            y1: word.bbox.y1,
            confidence: word.confidence,
          })
        }
      }
    }
  }
  return words
}

function scoreParse(parsed: OcrRosterParse): number {
  const confident = parsed.matches.filter((row) => row.player && row.confidence >= 0.7).length
  return confident * 10 + parsed.matched.length - parsed.unmatched.length * 0.05
}

export async function recognizeRosterImage(
  file: Blob,
  onProgress?: (progress: OcrProgress) => void,
): Promise<OcrRosterParse> {
  onProgress?.({ status: 'Preparing screenshot', progress: 0.05 })
  const { passes } = await preprocessPasses(file)
  onProgress?.({ status: 'Loading reader', progress: 0.12 })
  const { createWorker, PSM } = await loadTesseract()
  const worker = await createWorker('eng', 1, {
    logger: (message) => {
      onProgress?.({
        status: message.status || 'Reading screenshot',
        progress: Math.max(0.12, Math.min(0.95, message.progress ?? 0)),
      })
    },
  })

  const recognizePass = async (canvas: HTMLCanvasElement, psm: string) => {
    await worker.setParameters({
      tessedit_pageseg_mode: psm as typeof PSM.SPARSE_TEXT,
      preserve_interword_spaces: '1',
    })
    const result = await worker.recognize(canvas, {}, { text: true, blocks: true })
    const words = collectWords(result.data)
    return parseOcrRosterText(result.data.text || '', words, canvas.width)
  }

  try {
    onProgress?.({ status: 'Reading roster rows', progress: 0.2 })
    let best = await recognizePass(passes[0].canvas, PSM.SPARSE_TEXT)
    if (best.layout === 'h2h') {
      onProgress?.({ status: 'Reading your team column', progress: 0.55 })
      const left = cropCanvas(passes[0].canvas, 0.52)
      const leftParse = await recognizePass(left, PSM.SINGLE_COLUMN)
      if (leftParse.matched.length >= 5) {
        best = { ...leftParse, layout: 'h2h', columnNote: best.columnNote ?? 'Head-to-head screenshot detected. Using the left column as Your Team.' }
      }
    }
    if (best.matched.length < 5) {
      onProgress?.({ status: 'Trying a sharper contrast pass', progress: 0.62 })
      const fallback = await recognizePass(passes[1].canvas, PSM.SINGLE_BLOCK)
      if (scoreParse(fallback) > scoreParse(best)) best = fallback
    }
    if (best.matched.length < 5) {
      onProgress?.({ status: 'Trying a single-column pass', progress: 0.8 })
      const column = await recognizePass(passes[0].canvas, PSM.SINGLE_COLUMN)
      if (scoreParse(column) > scoreParse(best)) best = column
    }
    onProgress?.({ status: 'Matching players', progress: 0.98 })
    return best
  } finally {
    await worker.terminate()
  }
}
