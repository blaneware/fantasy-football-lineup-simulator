import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function memoryStorage() {
  const store = new Map()
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null
    },
    setItem(key, value) {
      store.set(key, String(value))
    },
    removeItem(key) {
      store.delete(key)
    },
  }
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

const originalStorage = globalThis.localStorage
const originalFetch = globalThis.fetch

try {
  globalThis.localStorage = memoryStorage()
  const espn = await server.ssrLoadModule('/src/lib/espn.ts')
  const sync = await server.ssrLoadModule('/src/lib/leagueSync.ts')
  const host = await server.ssrLoadModule('/src/lib/leagueApiHost.ts')

  const url = espn.parseEspnLeagueInput(
    'https://fantasy.espn.com/football/team?leagueId=899513&teamId=4&seasonId=2026',
  )
  assert(url.leagueId === '899513' && url.teamId === 4 && url.seasonId === '2026', 'ESPN URL parse failed')
  assert(espn.parseEspnLeagueInput('899513').leagueId === '899513', 'ESPN league ID parse failed')

  const sleeperSaved = sync.saveSleeperLeagueSync({
    username: 'ffballers',
    userId: '123',
    leagueId: '999',
    leagueName: 'Sunday Crew',
    season: '2026',
    syncedAt: 1_700_000_000_000,
  })
  assert(sleeperSaved.last?.platform === 'sleeper', 'Sleeper sync should become last')
  assert(sync.loadLeagueSync().sleeper?.username === 'ffballers', 'Sleeper username should persist')

  const espnSaved = sync.saveEspnLeagueSync({
    leagueId: '899513',
    leagueName: 'Public Fixture',
    season: '2026',
    teamId: 4,
    teamName: 'Team 4',
    syncedAt: 1_700_000_100_000,
  })
  assert(espnSaved.last?.platform === 'espn', 'ESPN sync should become last')
  assert(sync.loadLeagueSync().sleeper?.leagueId === '999', 'Sleeper league should stay saved beside ESPN')
  assert(sync.leagueSyncLabel(espnSaved.last).includes('Team 4'), 'ESPN sync label should include team')
  assert(sync.formatSyncedAt(Date.now() - 10_000) === 'just now', 'Recent sync should read just now')

  const failed = sync.markLeagueSyncError('Could not find that ESPN team anymore.')
  assert(failed.last?.lastError === 'Could not find that ESPN team anymore.', 'Sync errors should persist')

  globalThis.fetch = async (input) => {
    const href = String(input)
    if (href.includes('/api/yahoo/status')) {
      return new Response('<html>missing</html>', { status: 404, headers: { 'Content-Type': 'text/html' } })
    }
    throw new Error(`Unexpected fetch ${href}`)
  }
  const staticHost = await host.probeLeagueApiHost()
  assert(staticHost.available === false && staticHost.yahooConfigured === false, 'Static 404 host should hide league APIs')

  globalThis.fetch = async (input) => {
    const href = String(input)
    if (href.includes('/api/yahoo/status')) {
      return new Response(JSON.stringify({ configured: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    throw new Error(`Unexpected fetch ${href}`)
  }
  const localHost = await host.probeLeagueApiHost()
  assert(localHost.available === true && localHost.yahooConfigured === false, 'Local JSON host should keep proxy available')

  globalThis.fetch = originalFetch
  const live = await originalFetch(
    'https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/899513?view=mRoster&view=mTeam&view=mSettings',
  )
  assert(live.ok, `Public ESPN fixture league should load, got ${live.status}`)
  const payload = await live.json()
  assert(Array.isArray(payload.teams) && payload.teams.length === 10, `Expected 10 ESPN teams, got ${payload.teams?.length}`)

  const imported = await espn.fetchEspnLeague('899513')
  assert(imported.leagueId === '899513', 'Public ESPN import should keep league ID')
  assert(imported.teams.length === 10, `Public ESPN import should parse 10 teams, got ${imported.teams.length}`)
  console.log(`league sync checks passed: ${imported.name} · ${imported.teams.length} teams`)
} finally {
  globalThis.localStorage = originalStorage
  globalThis.fetch = originalFetch
  await server.close()
}
