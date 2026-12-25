import { useEffect, useMemo, useState } from 'react'
import { fillImportedLineup, type ImportResult } from '../lib/importLineup'
import { imageFromClipboard } from '../lib/clipboardImage'
import { ScreenshotImport } from './ScreenshotImport'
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
import {
  EspnImportError,
  fetchEspnLeague,
  tryParseEspnLeagueInput,
  type EspnLeagueImport,
  type EspnTeam,
} from '../lib/espn'
import { parseRosterPaste } from '../lib/rosterPaste'
import { fetchYahooStatus } from '../lib/yahoo'
import { saveSleeperUsername } from '../lib/proWaitlist'
import type { ScoringSettings, SlotCounts } from '../lib/types'

export type { ImportResult }

type Platform = 'sleeper' | 'espn' | 'yahoo' | 'screenshot'

function pastePreview(raw: string): { matched: number; unmatched: number } | null {
  if (!raw.trim()) return null
  const parsed = parseRosterPaste(raw)
  return { matched: parsed.matched.length, unmatched: parsed.unmatched.length }
}

function previewLabel(preview: { matched: number; unmatched: number }): string {
  const players = `${preview.matched} player${preview.matched === 1 ? '' : 's'} recognized`
  if (preview.unmatched === 0) return players
  return `${players} · ${preview.unmatched} unmatched`
}

function espnLookupMessage(error: unknown, usedCookies: boolean): string {
  if (error instanceof EspnImportError) {
    if (error.kind === 'invalid') return error.message
    if (error.kind === 'private') {
      return usedCookies
        ? 'ESPN still blocked that private league. Paste your roster below — that is the fastest path on a phone. Cookie import only works when this site is running with the import proxy.'
        : 'This ESPN league looks private, so a public lookup was blocked. Paste your roster below (fastest on a phone). You can also ask your commissioner to make the league public for a minute, or open Private league if you are using a host with the import proxy.'
    }
    if (error.kind === 'proxy') {
      return 'Private league cookies only work when this site is running with the import proxy. On this public site, paste your roster below instead.'
    }
    if (error.kind === 'unavailable') {
      return 'This site could not load that ESPN league from the browser. Paste your roster below — copy it straight from your ESPN team page.'
    }
    if (error.kind === 'not-found') {
      return 'ESPN could not find that league. Check the URL or League ID, or paste your roster below.'
    }
  }
  return 'Could not load that ESPN league. Paste your roster below to keep going.'
}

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
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const onPaste = (event: ClipboardEvent) => {
      const file = imageFromClipboard(event.clipboardData)
      if (!file) return
      event.preventDefault()
      setScreenshotFile(file)
      setPlatform('screenshot')
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('paste', onPaste)
    }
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
            <p>Sleeper live import, paste a roster, or upload a screenshot. No simulator login.</p>
          </div>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>
        <div className="seg platform-tabs">
          {([
            ['sleeper', 'Sleeper'],
            ['espn', 'ESPN'],
            ['yahoo', 'Yahoo'],
            ['screenshot', 'Screenshot'],
          ] as const).map(([id, label]) => (
            <button key={id} className={platform === id ? 'on' : ''} onClick={() => setPlatform(id)}>
              {label}
            </button>
          ))}
        </div>
        {platform === 'sleeper' && (
          <SleeperTab onImport={onImport} onScreenshot={() => setPlatform('screenshot')} />
        )}
        {platform === 'espn' && (
          <EspnTab slots={slots} scoring={scoring} onImport={onImport} onScreenshot={() => setPlatform('screenshot')} />
        )}
        {platform === 'yahoo' && (
          <YahooTab slots={slots} scoring={scoring} onImport={onImport} onScreenshot={() => setPlatform('screenshot')} />
        )}
        {platform === 'screenshot' && (
          <ScreenshotImport slots={slots} scoring={scoring} onImport={onImport} incomingFile={screenshotFile} />
        )}
      </div>
    </div>
  )
}

function SleeperTab({
  onImport,
  onScreenshot,
}: {
  onImport: (result: ImportResult) => void
  onScreenshot: () => void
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
      saveSleeperUsername(user.username || username)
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
      <ScreenshotShortcut onScreenshot={onScreenshot} />
    </div>
  )
}

function ScreenshotShortcut({ onScreenshot }: { onScreenshot: () => void }) {
  return (
    <button className="ghost screenshot-shortcut" type="button" onClick={onScreenshot}>
      Upload screenshot of your roster for quick import
    </button>
  )
}

function EspnTab({
  slots,
  scoring,
  onImport,
  onScreenshot,
}: {
  slots: SlotCounts
  scoring: ScoringSettings
  onImport: (result: ImportResult) => void
  onScreenshot: () => void
}) {
  const [leagueInput, setLeagueInput] = useState('')
  const [espnS2, setEspnS2] = useState('')
  const [swid, setSwid] = useState('')
  const [paste, setPaste] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pasteError, setPasteError] = useState<string | null>(null)
  const [league, setLeague] = useState<EspnLeagueImport | null>(null)
  const [privateOpen, setPrivateOpen] = useState(false)
  const parsedInput = useMemo(() => tryParseEspnLeagueInput(leagueInput), [leagueInput])
  const pasteStats = useMemo(() => pastePreview(paste), [paste])
  const usedCookies = Boolean(espnS2.trim() && swid.trim())

  async function lookup() {
    setBusy(true)
    setError(null)
    setLeague(null)
    try {
      setLeague(await fetchEspnLeague(leagueInput, espnS2, swid))
    } catch (err) {
      setError(espnLookupMessage(err, usedCookies))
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
      setPasteError('No simulator players matched that ESPN paste.')
      return
    }
    setPasteError(null)
    onImport({
      source: 'ESPN paste',
      slots,
      scoring,
      lineup: fillImportedLineup(slots, parsed.matched),
      unmatched: parsed.unmatched,
    })
  }

  const teams = league
    ? [...league.teams].sort((a, b) => {
        if (a.id === league.preferredTeamId) return -1
        if (b.id === league.preferredTeamId) return 1
        return 0
      })
    : []

  return (
    <div className="import-body">
      <p className="lede">
        Paste your ESPN league URL or League ID for a public league. Private leagues are fastest with Paste ESPN Roster.
      </p>
      <a className="ghost link-btn import-open-link" href="https://fantasy.espn.com/football/" target="_blank" rel="noreferrer">
        Open ESPN Fantasy
      </a>
      <ol className="import-steps">
        <li>Open ESPN Fantasy and go to your league or team page.</li>
        <li>On a phone, copy the page link. On a computer, copy the URL from the address bar.</li>
        <li>Paste that URL or the League ID below, then tap Load ESPN league.</li>
      </ol>
      <label className="field">
        ESPN league URL or League ID
        <input
          value={leagueInput}
          onChange={(event) => setLeagueInput(event.target.value)}
          placeholder="Paste ESPN URL or League ID"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </label>
      {parsedInput && (
        <p className="hint">
          League {parsedInput.leagueId}
          {parsedInput.seasonId ? ` · ${parsedInput.seasonId}` : ''}
          {parsedInput.teamId != null ? ` · team ${parsedInput.teamId}` : ''}
        </p>
      )}
      <button className="ghost private-toggle" onClick={() => setPrivateOpen((open) => !open)} aria-expanded={privateOpen}>
        {privateOpen ? 'Hide private league options' : 'Private league?'}
      </button>
      {privateOpen && (
        <div className="help-box private-box">
          <p>
            Private ESPN leagues cannot use a one-click ESPN login. Fastest on a phone: paste your roster below.
            You can also ask your commissioner to briefly set the league public.
          </p>
          <p>
            espn_s2 and SWID cookies only work if this site is running with the import proxy.
            They do not work on this public website by themselves.
          </p>
          <div className="cookie-grid">
            <label className="field">
              espn_s2
              <input value={espnS2} onChange={(event) => setEspnS2(event.target.value)} placeholder="Private league cookie" autoComplete="off" />
            </label>
            <label className="field">
              SWID
              <input value={swid} onChange={(event) => setSwid(event.target.value)} placeholder="{XXXXXXXX-XXXX-...}" autoComplete="off" />
            </label>
          </div>
          <p className="hint">
            On a computer: log in at ESPN, open the browser cookie list for fantasy.espn.com, then copy espn_s2 and SWID.
            Use this only with a host that runs the import proxy, such as local preview.
          </p>
        </div>
      )}
      <button className="primary" disabled={busy} onClick={() => void lookup()}>
        {busy ? 'Loading ESPN…' : 'Load ESPN league'}
      </button>
      {error && <p className="form-error">{error}</p>}
      {league && (
        <div className="choice-list">
          <p className="hint">
            {league.name} · {league.season} · {league.preferredTeamId != null ? 'your team is highlighted' : 'pick your team'}
          </p>
          {teams.map((team) => {
            const mine = league.preferredTeamId === team.id
            return (
              <button key={team.id} className={`choice${mine ? ' mine' : ''}`} onClick={() => importTeam(team)}>
                <b>{team.name}{mine ? ' · Your team' : ''}</b>
                <small>{team.starters.length} matched starters</small>
              </button>
            )
          })}
        </div>
      )}
      <div className="paste-block">
        <h3>Paste ESPN Roster</h3>
        <p className="hint">Copy straight from your ESPN team page and paste. Positions and junk strip automatically.</p>
        <ol className="import-steps">
          <li>Open your ESPN team page.</li>
          <li>Select your roster and copy it.</li>
          <li>Paste it below and import.</li>
        </ol>
        <textarea value={paste} onChange={(event) => setPaste(event.target.value)} placeholder={'QB Josh Allen\nRB Jahmyr Gibbs\nWR Puka Nacua'} />
        {pasteStats && <p className="paste-preview">{previewLabel(pasteStats)}</p>}
        <button className="primary" onClick={importPaste}>Import pasted ESPN roster</button>
        {pasteError && <p className="form-error">{pasteError}</p>}
      </div>
      <ScreenshotShortcut onScreenshot={onScreenshot} />
    </div>
  )
}

function YahooTab({
  slots,
  scoring,
  onImport,
  onScreenshot,
}: {
  slots: SlotCounts
  scoring: ScoringSettings
  onImport: (result: ImportResult) => void
  onScreenshot: () => void
}) {
  const [paste, setPaste] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [yahooReady, setYahooReady] = useState(false)
  const pasteStats = useMemo(() => pastePreview(paste), [paste])

  useEffect(() => {
    void fetchYahooStatus().then((status) => setYahooReady(status.configured))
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
        Open your Yahoo team, copy the roster, and paste it below. Slot labels like QB, W/R/T, DEF, BN, and IR are stripped automatically.
      </p>
      <a className="ghost link-btn import-open-link" href="https://football.fantasysports.yahoo.com/" target="_blank" rel="noreferrer">
        Open Yahoo Fantasy
      </a>
      <ol className="import-steps">
        <li>Open your team.</li>
        <li>Copy your roster.</li>
        <li>Paste below.</li>
      </ol>
      {yahooReady ? (
        <a className="ghost link-btn" href="/api/yahoo/start">Connect Yahoo</a>
      ) : (
        <p className="hint">Direct Yahoo login sync isn’t live yet. Fast paste is the quickest path.</p>
      )}
      <div className="paste-block">
        <h3>Paste Yahoo Roster</h3>
        <textarea
          value={paste}
          onChange={(event) => setPaste(event.target.value)}
          placeholder={'QB  Josh Allen  BUF\nRB  Jahmyr Gibbs  DET\nW/R/T  Puka Nacua  LAR\nDEF  Chiefs  KC'}
        />
        {pasteStats && <p className="paste-preview">{previewLabel(pasteStats)}</p>}
        <button className="primary" onClick={importPaste}>Import Yahoo roster</button>
      </div>
      <ScreenshotShortcut onScreenshot={onScreenshot} />
      {error && <p className="form-error">{error}</p>}
    </div>
  )
}
