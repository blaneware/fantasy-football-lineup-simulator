export interface LeagueApiHost {
  available: boolean
  yahooConfigured: boolean
}

const STATIC_HOST: LeagueApiHost = { available: false, yahooConfigured: false }

function looksLikeJson(response: Response): boolean {
  const type = response.headers.get('content-type') || ''
  return type.includes('application/json')
}

function isLocalHost(): boolean {
  if (typeof window === 'undefined') return true
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

export async function probeLeagueApiHost(): Promise<LeagueApiHost> {
  if (!isLocalHost()) return STATIC_HOST
  try {
    const response = await fetch('/api/yahoo/status', {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok || !looksLikeJson(response)) return STATIC_HOST
    const payload = (await response.json()) as { configured?: unknown }
    return {
      available: true,
      yahooConfigured: payload.configured === true,
    }
  } catch {
    return STATIC_HOST
  }
}
