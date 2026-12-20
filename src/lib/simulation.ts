import { samplePlayerPoints } from './projections'
import type { PlayerProjection, SimResult } from './types'

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function teamScore(ids: string[], projections: Map<string, PlayerProjection>, rng: () => number): number {
  let total = 0
  for (const id of ids) {
    const proj = projections.get(id)
    if (!proj) continue
    total += samplePlayerPoints(proj, rng)
  }
  return total
}

export function runHeadToHead(
  youIds: string[],
  oppIds: string[],
  projections: Map<string, PlayerProjection>,
  trials = 10000,
  seed = 2026,
): SimResult {
  const rng = mulberry32(seed)
  const youScores = new Array<number>(trials)
  const oppScores = new Array<number>(trials)
  let wins = 0
  let ties = 0
  let margin = 0
  let youSum = 0
  let oppSum = 0

  for (let i = 0; i < trials; i += 1) {
    const you = teamScore(youIds, projections, rng)
    const opp = teamScore(oppIds, projections, rng)
    youScores[i] = you
    oppScores[i] = opp
    youSum += you
    oppSum += opp
    margin += you - opp
    if (you > opp + 0.05) wins += 1
    else if (Math.abs(you - opp) <= 0.05) ties += 1
  }

  const all = [...youScores, ...oppScores]
  const min = Math.min(...all)
  const max = Math.max(...all)
  const binSize = Math.max(2, Math.ceil((max - min) / 18) || 2)
  const binStart = Math.floor(min / binSize) * binSize
  const bins = Math.max(8, Math.ceil((max - binStart) / binSize) + 1)
  const youHist = new Array<number>(bins).fill(0)
  const oppHist = new Array<number>(bins).fill(0)
  for (let i = 0; i < trials; i += 1) {
    youHist[Math.min(bins - 1, Math.floor((youScores[i] - binStart) / binSize))] += 1
    oppHist[Math.min(bins - 1, Math.floor((oppScores[i] - binStart) / binSize))] += 1
  }

  return {
    trials,
    winProb: wins / trials,
    tieProb: ties / trials,
    expectedMargin: margin / trials,
    youMean: youSum / trials,
    oppMean: oppSum / trials,
    youHist,
    oppHist,
    binStart,
    binSize,
  }
}
