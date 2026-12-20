import { useEffect, useState } from 'react'
import { fillImportedLineup } from '../lib/importLineup'
import {
  fetchSleeperLeagues,
  fetchSleeperRosters,
  fetchSleeperUser,
  loadSleeperPlayers,
  mapSleeperPlayers,
  scoringFromSleeper,
  slotsFromSleeper,
  type SleeperLeague,
} from '../lib/sleeper'
import { fetchEspnLeague, type EspnLeagueImport, type EspnTeam } from '../lib/espn'
import { parseRosterPaste } from '../lib/rosterPaste'
import { fetchYahooStatus, type YahooStatus } from '../lib/yahoo'
import type { LineupMap, ScoringSettings, SlotCounts } from '../lib/types'

export interface ImportResult {
  source: string
  slots: SlotCounts
  scoring: ScoringSettings
  lineup: LineupMap
  unmatched: string[]
}

type Platform = 'sleeper' | 'espn' | 'yahoo'

export function ImportModal({
  slots,
  scoring,
  onClose,
  onImport,
}: {
  slots: SlotCounts
  scoring: ScoringSettings
  onClose: () => void
  onImport: (result: ImportResult) => void
}) {
  const [platform, setPlatform] = useState<Platform>('sleeper')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal import-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="panel-head">
          <div>
            <h2 id="import-title">Import League / Roster</h2>
            <p>Sleeper, ESPN, and Yahoo — live import or paste. No simulator login.</p>
          </div>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>
        <div className="seg platform-tabs">
          {([
            ['sleeper', 'Sleeper'],
            ['espn', 'ESPN'],
            ['yahoo', 'Yahoo'],
          ] as const).map(([id, label]) => (
            <button key={id} className={platform === id ? 'on' : ''} onClick={() => setPlatform(id)}>
              {label}
            </button>
          ))}
        </div>
        {platform === 'sleeper' && <SleeperTab onImport={onImport} />}
        {platform === 'espn' && <EspnTab slots={slots} scoring={scoring} onImport={onImport} />}
        {platform === 'yahoo' && <YahooTab slots={slots} scoring={scoring} onImport={onImport} />}
      </div>
    </div>
  )
}

function SleeperTab({
  onImport,
}: {
  onImport: (result: ImportResult) => void
}) {
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [season, setSeason] = useState<string | null>(null)
  const [leagues, setLeagues] = useState<SleeperLeague[]>([])
  const [userId, setUserId] = useState<string | null>(null)

  async function lookup() {
    setBusy(true)
    setError(null)
    setLeagues([])
    try {
      const user = await fetchSleeperUser(username)
      const result = await fetchSleeperLeagues(user.user_id)
      setUserId(user.user_id)
      setSeason(result.season)
      setLeagues(result.leagues)
      if (result.leagues.length === 0) {
        setError(`No NFL leagues found for ${user.display_name || user.username} in 2026 or 2025.`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sleeper lookup failed.')
    } finally {
      setBusy(false)
    }
  }

  async function importLeague(league: SleeperLeague) {
    if (!userId) return
    setBusy(true)
    setError(null)
    try {
      const [rosters, catalog] = await Promise.all([
        fetchSleeperRosters(league.league_id),
        loadSleeperPlayers(),
      ])
      const mine = rosters.find((roster) => roster.owner_id === userId)
      if (!mine) throw new Error('Could not find your roster in that Sleeper league.')
      const starters = mapSleeperPlayers(mine.starters ?? [], catalog)
      const all = mapSleeperPlayers(mine.players ?? [], catalog)
      const nextSlots = slotsFromSleeper(league.roster_positions)
      onImport({
        source: `Sleeper · ${league.name} · ${season}`,
        slots: nextSlots,
        scoring: scoringFromSleeper(league),
        lineup: fillImportedLineup(nextSlots, starters.matched, all.matched),
        unmatched: [...new Set([...starters.unmatched, ...all.unmatched])],
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sleeper import failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="import-body">
      <p className="lede">
        Uses Sleeper’s public read-only API. Enter any username — no Sleeper password required.
      </p>
      <label className="field">
        Sleeper username
        <input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="e.g. ffballers" />
      </label>
      <button className="primary" disabled={busy} onClick={() => void lookup()}>
        {busy ? 'Looking up…' : 'Find leagues'}
      </button>
      {season && leagues.length > 0 && (
        <p className="hint">Showing {season} leagues{season === '2025' ? ' (2026 fallback)' : ''}.</p>
      )}
      <div className="choice-list">
        {leagues.map((league) => (
          <button key={league.league_id} className="choice" disabled={busy} onClick={() => void importLeague(league)}>
            <b>{league.name}</b>
            <small>{league.season} · {league.roster_positions.filter((pos) => pos !== 'BN').join(' ')}</small>
          </button>
        ))}
      </div>
      {error && <p className="form-error">{error}</p>}
      <p className="hint">Scoring, roster slots, and starters import automatically from the selected league.</p>
    </div>
  )
}

function EspnTab({
  slots,
  scoring,
  onImport,
}: {
  slots: SlotCounts
  scoring: ScoringSettings
  onImport: (result: ImportResult) => void
}) {
  const [leagueId, setLeagueId] = useState('')
  const [espnS2, setEspnS2] = useState('')
  const [swid, setSwid] = useState('')
  const [paste, setPaste] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [league, setLeague] = useState<EspnLeagueImport | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)

  async function lookup() {
    setBusy(true)
    setError(null)
    setLeague(null)
    try {
      setLeague(await fetchEspnLeague(leagueId, espnS2, swid))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ESPN lookup failed.')
    } finally {
      setBusy(false)
    }
  }

  function importTeam(team: EspnTeam) {
    if (!league) return
    onImport({
      source: `ESPN · ${league.name} · ${team.name} · ${league.season}`,
      slots: league.slots,
      scoring: league.scoring,
      lineup: fillImportedLineup(league.slots, team.starters, team.bench),
      unmatched: team.unmatched,
    })
  }

  function importPaste() {
    const parsed = parseRosterPaste(paste)
    if (parsed.matched.length === 0) {
      setError('No simulator players matched that ESPN paste.')
      return
    }
    onImport({
      source: 'ESPN paste',
      slots,
      scoring,
      lineup: fillImportedLineup(slots, parsed.matched),
      unmatched: parsed.unmatched,
    })
  }

  return (
    <div className="import-body">
      <p className="lede">
        Public ESPN leagues load from the league ID. Private leagues need espn_s2 and SWID, or the paste box below.
      </p>
      <label className="field">
        ESPN League ID
        <input value={leagueId} onChange={(event) => setLeagueId(event.target.value)} placeholder="e.g. 899513" inputMode="numeric" />
      </label>
      <div className="cookie-grid">
        <label className="field">
          espn_s2 <span className="optional">optional</span>
          <input value={espnS2} onChange={(event) => setEspnS2(event.target.value)} placeholder="Private league cookie" autoComplete="off" />
        </label>
        <label className="field">
          SWID <span className="optional">optional</span>
          <input value={swid} onChange={(event) => setSwid(event.target.value)} placeholder="{XXXXXXXX-XXXX-...}" autoComplete="off" />
        </label>
      </div>
      <button className="ghost help-toggle" onClick={() => setHelpOpen((open) => !open)}>
        How to find these
      </button>
      {helpOpen && (
        <div className="help-box">
          Log in at fantasy.espn.com, open DevTools → Application → Cookies → fantasy.espn.com, then copy espn_s2 and SWID.
          Cookies stay in this browser session and are only sent to the local import proxy for private leagues.
        </div>
      )}
      <button className="primary" disabled={busy} onClick={() => void lookup()}>
        {busy ? 'Fetching ESPN…' : 'Fetch ESPN league'}
      </button>
      {league && (
        <div className="choice-list">
          <p className="hint">{league.name} · {league.season} · pick your team</p>
          {league.teams.map((team) => (
            <button key={team.id} className="choice" onClick={() => importTeam(team)}>
              <b>{team.name}</b>
              <small>{team.starters.length} matched starters</small>
            </button>
          ))}
        </div>
      )}
      <div className="paste-block">
        <h3>Paste ESPN Roster</h3>
        <p className="hint">For private-league managers who do not want to grab cookies. One player per line is enough.</p>
        <textarea value={paste} onChange={(event) => setPaste(event.target.value)} placeholder={'QB Josh Allen\nRB Jahmyr Gibbs\nWR Puka Nacua'} />
        <button className="ghost" onClick={importPaste}>Import pasted ESPN roster</button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </div>
  )
}

function YahooTab({
  slots,
  scoring,
  onImport,
}: {
  slots: SlotCounts
  scoring: ScoringSettings
  onImport: (result: ImportResult) => void
}) {
  const [paste, setPaste] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<YahooStatus>({
    configured: false,
    message: 'Connect Yahoo (requires Yahoo Developer App credentials)',
  })

  useEffect(() => {
    void fetchYahooStatus().then(setStatus)
  }, [])

  function importPaste() {
    const parsed = parseRosterPaste(paste)
    if (parsed.matched.length === 0) {
      setError('No simulator players matched that Yahoo paste.')
      return
    }
    setError(null)
    onImport({
      source: 'Yahoo paste',
      slots,
      scoring,
      lineup: fillImportedLineup(slots, parsed.matched),
      unmatched: parsed.unmatched,
    })
  }

  return (
    <div className="import-body">
      <p className="lede">
        Paste a Yahoo roster table, CSV, or player list. Slot labels like QB, W/R/T, DEF, BN, and IR are stripped automatically.
      </p>
      <textarea
        value={paste}
        onChange={(event) => setPaste(event.target.value)}
        placeholder={'QB  Josh Allen  BUF\nRB  Jahmyr Gibbs  DET\nW/R/T  Puka Nacua  LAR\nDEF  Chiefs  KC'}
      />
      <button className="primary" onClick={importPaste}>Import Yahoo roster</button>
      <div className="oauth-box">
        <h3>Yahoo OAuth2 sync</h3>
        <p className="hint">
          Live Yahoo API sync uses server env vars YAHOO_CLIENT_ID and YAHOO_CLIENT_SECRET.
          The client secret never ships to the browser.
        </p>
        {status.configured ? (
          <a className="primary link-btn" href="/api/yahoo/start">Connect Yahoo</a>
        ) : (
          <button className="ghost" disabled>
            Connect Yahoo (requires Yahoo Developer App credentials)
          </button>
        )}
        <p className="hint">{status.message}</p>
      </div>
      {error && <p className="form-error">{error}</p>}
    </div>
  )
}
