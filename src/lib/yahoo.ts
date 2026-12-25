import { probeLeagueApiHost, type LeagueApiHost } from './leagueApiHost'

export interface YahooStatus {
  configured: boolean
  hostAvailable: boolean
}

export async function fetchYahooStatus(): Promise<YahooStatus> {
  const host: LeagueApiHost = await probeLeagueApiHost()
  return {
    configured: host.yahooConfigured,
    hostAvailable: host.available,
  }
}
