export interface YahooStatus {
  configured: boolean
  message: string
}

export async function fetchYahooStatus(): Promise<YahooStatus> {
  try {
    const response = await fetch('/api/yahoo/status')
    if (!response.ok) {
      return {
        configured: false,
        message: 'Connect Yahoo (requires Yahoo Developer App credentials)',
      }
    }
    return (await response.json()) as YahooStatus
  } catch {
    return {
      configured: false,
      message: 'Connect Yahoo (requires Yahoo Developer App credentials)',
    }
  }
}
