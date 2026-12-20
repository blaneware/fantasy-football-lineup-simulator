export function pts(value: number, digits = 1): string {
  return value.toFixed(digits)
}

export function pct(value: number): string {
  return `${Math.round(value * 100)}%`
}

export function signed(value: number, digits = 1): string {
  const formatted = value.toFixed(digits)
  return value > 0 ? `+${formatted}` : formatted
}

export function ordinal(rank: number): string {
  const mod100 = rank % 100
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`
  switch (rank % 10) {
    case 1:
      return `${rank}st`
    case 2:
      return `${rank}nd`
    case 3:
      return `${rank}rd`
    default:
      return `${rank}th`
  }
}
