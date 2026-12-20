export type VerdictId = 'favorite' | 'edge' | 'tossup' | 'underdog'

export interface Verdict {
  id: VerdictId
  label: string
  tone: 'good' | 'caution' | 'bad'
}

export function verdictFor(winProb: number): Verdict {
  if (winProb >= 0.65) return { id: 'favorite', label: 'Strong Favorite', tone: 'good' }
  if (winProb >= 0.55) return { id: 'edge', label: 'Slight Edge', tone: 'good' }
  if (winProb >= 0.45) return { id: 'tossup', label: 'Toss-Up', tone: 'caution' }
  return { id: 'underdog', label: 'Underdog', tone: 'bad' }
}
