import { PLAYERS } from '../data/players'
import { matchPlayer, normalizeName } from './names'
import { parseRosterPaste } from './rosterPaste'
import type { Player } from './types'

const HEADER_LINE = /^(starters?|bench|roster|lineup|players?|my team|fantasy|football|espn|yahoo|sleeper|week\s*\d+|matchup|proj(?:ection)?s?|stats?)$/i

export interface OcrRosterParse {
  text: string
  matched: Player[]
  unmatched: string[]
}

export interface OcrProgress {
  status: string
  progress: number
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const prev = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 0; i < a.length; i += 1) {
    let last = i
    prev[0] = i + 1
    for (let j = 0; j < b.length; j += 1) {
      const next = a[i] === b[j] ? last : Math.min(last, prev[j], prev[j + 1]) + 1
      last = prev[j + 1]
      prev[j + 1] = next
    }
  }
  return prev[b.length]
}

function fuzzyMatchPlayer(rawName: string): Player | null {
  const key = normalizeName(rawName)
  if (key.length < 6) return null
  const maxDistance = key.length >= 12 ? 2 : 1
  let best: Player | null = null
  let bestDistance = maxDistance + 1
  let ties = 0
  for (const player of PLAYERS) {
    const distance = editDistance(key, normalizeName(player.name))
    if (distance < bestDistance) {
      best = player
      bestDistance = distance
      ties = 1
    } else if (distance === bestDistance) {
      ties += 1
    }
  }
  if (!best || bestDistance > maxDistance || ties !== 1) return null
  return best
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

function scanCatalogPlayers(text: string, used: Set<string>): Player[] {
  const haystack = ` ${normalizeName(text)} `
  const found: Player[] = []
  const ranked = [...PLAYERS].sort((a, b) => normalizeName(b.name).length - normalizeName(a.name).length)
  for (const player of ranked) {
    if (used.has(player.id)) continue
    const name = normalizeName(player.name)
    if (name.length < 6) continue
    if (!haystack.includes(` ${name} `)) continue
    used.add(player.id)
    found.push(player)
  }
  return found
}

export function parseOcrRosterText(raw: string): OcrRosterParse {
  const text = cleanOcrRosterText(raw)
  const parsed = parseRosterPaste(text)
  const matched = [...parsed.matched]
  const used = new Set(matched.map((player) => player.id))
  const unmatched: string[] = []

  for (const name of parsed.unmatched) {
    const fuzzy = fuzzyMatchPlayer(name) ?? matchPlayer(name)
    if (fuzzy && !used.has(fuzzy.id)) {
      matched.push(fuzzy)
      used.add(fuzzy.id)
    } else if (!fuzzy) {
      unmatched.push(name)
    }
  }

  for (const player of scanCatalogPlayers(text, used)) {
    matched.push(player)
  }

  return { text, matched, unmatched }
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

export async function preprocessRosterImage(file: Blob): Promise<HTMLCanvasElement> {
  const image = await loadImage(file)
  const maxWidth = 1400
  const scale = Math.min(1, maxWidth / Math.max(image.width, 1))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Could not prepare that screenshot.')
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)

  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = pixels.data
  let luminanceSum = 0
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    data[i] = gray
    data[i + 1] = gray
    data[i + 2] = gray
    luminanceSum += gray
  }
  const average = luminanceSum / (data.length / 4)
  const invert = average < 118
  const contrast = 1.35
  for (let i = 0; i < data.length; i += 4) {
    let value = data[i]
    if (invert) value = 255 - value
    value = Math.max(0, Math.min(255, (value - 128) * contrast + 128))
    data[i] = value
    data[i + 1] = value
    data[i + 2] = value
  }
  ctx.putImageData(pixels, 0, 0)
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

export async function recognizeRosterImage(
  file: Blob,
  onProgress?: (progress: OcrProgress) => void,
): Promise<OcrRosterParse> {
  onProgress?.({ status: 'Preparing screenshot', progress: 0.05 })
  const canvas = await preprocessRosterImage(file)
  onProgress?.({ status: 'Loading reader', progress: 0.12 })
  const { createWorker } = await loadTesseract()
  const worker = await createWorker('eng', 1, {
    logger: (message) => {
      onProgress?.({
        status: message.status || 'Reading screenshot',
        progress: Math.max(0.12, Math.min(0.95, message.progress ?? 0)),
      })
    },
  })
  try {
    const result = await worker.recognize(canvas)
    onProgress?.({ status: 'Matching players', progress: 0.98 })
    return parseOcrRosterText(result.data.text || '')
  } finally {
    await worker.terminate()
  }
}
