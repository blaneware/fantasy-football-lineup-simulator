export interface YahooStatus {
  configured: boolean
}

export async function fetchYahooStatus(): Promise<YahooStatus> {
  try {
    const response = await fetch('/api/yahoo/status', {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return { configured: false }
    const payload = (await response.json()) as { configured?: unknown }
    return { configured: payload.configured === true }
  } catch {
    return { configured: false }
  }
}
