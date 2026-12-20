import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

const ESPN_HOST = 'https://lm-api-reads.fantasy.espn.com'

function send(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(json)
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function cleanCookie(value: string): string {
  return value.replace(/[\r\n;]/g, '').trim()
}

function yahooConfigured(): boolean {
  return Boolean(process.env.YAHOO_CLIENT_ID && process.env.YAHOO_CLIENT_SECRET)
}

async function handleEspn(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    send(res, 405, { messages: ['POST required'] })
    return
  }
  let payload: { leagueId?: string; season?: string; espnS2?: string; swid?: string }
  try {
    payload = JSON.parse(await readBody(req)) as typeof payload
  } catch {
    send(res, 400, { messages: ['Invalid JSON body'] })
    return
  }

  const leagueId = String(payload.leagueId ?? '').trim()
  const season = String(payload.season ?? '').trim()
  if (!/^\d{1,12}$/.test(leagueId) || !/^20\d{2}$/.test(season)) {
    send(res, 400, { messages: ['leagueId and season are required'] })
    return
  }

  const espnS2 = cleanCookie(String(payload.espnS2 ?? ''))
  const swid = cleanCookie(String(payload.swid ?? ''))
  const url = `${ESPN_HOST}/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${leagueId}?view=mRoster&view=mTeam&view=mSettings`
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (espnS2 && swid) headers.Cookie = `espn_s2=${espnS2}; SWID=${swid}`

  try {
    const response = await fetch(url, { headers })
    const text = await response.text()
    res.statusCode = response.status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(text)
  } catch {
    send(res, 502, { messages: ['ESPN proxy request failed'] })
  }
}

async function handleYahoo(_req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  if (url.pathname === '/api/yahoo/status') {
    send(res, 200, {
      configured: yahooConfigured(),
      message: yahooConfigured()
        ? 'Yahoo Developer credentials detected. Connect Yahoo to start OAuth.'
        : 'Connect Yahoo (requires Yahoo Developer App credentials)',
    })
    return
  }

  if (url.pathname === '/api/yahoo/start') {
    if (!yahooConfigured()) {
      send(res, 503, {
        configured: false,
        message: 'Connect Yahoo (requires Yahoo Developer App credentials)',
      })
      return
    }
    const redirect = process.env.YAHOO_REDIRECT_URI || `${url.origin}/api/yahoo/callback`
    const auth = new URL('https://api.login.yahoo.com/oauth2/request_auth')
    auth.searchParams.set('client_id', process.env.YAHOO_CLIENT_ID ?? '')
    auth.searchParams.set('redirect_uri', redirect)
    auth.searchParams.set('response_type', 'code')
    auth.searchParams.set('language', 'en-us')
    res.statusCode = 302
    res.setHeader('Location', auth.toString())
    res.end()
    return
  }

  if (url.pathname === '/api/yahoo/callback') {
    send(res, 501, {
      messages: [
        'Yahoo OAuth callback is wired for YAHOO_CLIENT_ID / YAHOO_CLIENT_SECRET. Finish token exchange on a host with HTTPS redirect support, or paste a Yahoo roster.',
      ],
    })
    return
  }

  send(res, 404, { messages: ['Not found'] })
}

export function leagueApiPlugin(): Plugin {
  const attach = (middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      const host = req.headers.host || '127.0.0.1'
      const url = new URL(req.url || '/', `http://${host}`)
      if (url.pathname === '/api/espn-league') {
        void handleEspn(req, res)
        return
      }
      if (url.pathname.startsWith('/api/yahoo/')) {
        void handleYahoo(req, res, url)
        return
      }
      next()
    })
  }

  return {
    name: 'league-import-api',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}
