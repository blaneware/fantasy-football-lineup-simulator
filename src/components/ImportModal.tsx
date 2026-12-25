import { useEffect, useMemo, useState } from 'react'
import { fillImportedLineup, type ImportResult } from '../lib/importLineup'
import { imageFromClipboard } from '../lib/clipboardImage'
import { ScreenshotImport } from './ScreenshotImport'
import {
  fetchSleeperLeagues,
  fetchSleeperUser,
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
import { probeLeagueApiHost, type LeagueApiHost } from '../lib/leagueApiHost'
import { importEspnTeam, importSleeperLeague, resyncSavedLeague } from '../lib/leagueResync'
import {
  formatSyncedAt,
  leagueSyncLabel,
  loadLeagueSync,
  type LeagueSyncState,
} from '../lib/leagueSync'
import { loadSavedSleeperUsername, saveSleeperUsername } from '../lib/proWaitlist'
import type { ScoringSettings, SlotCounts } from '../lib/types'

export type { ImportResult }

type Platform = 'sleeper' | 'espn' | 'yahoo' | 'screenshot'

const STATIC_HOST: LeagueApiHost = { available: false, yahooConfigured: false }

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

function espnLookupMessage(error: unknown, usedCookies: boolean, hostAvailable: boolean): string {
  if (error instanceof EspnImportError) {
    if (error.kind === 'invalid') return error.message
    if (error.kind === 'private') {
      return usedCookies && hostAvailable
        ? 'ESPN still blocked that private league. Paste the roster or upload a screenshot — both stay on this device.'
        : 'This ESPN league looks private, so a public League ID lookup was blocked. Paste the roster or upload a screenshot below. We never ask for your ESPN password.'
    }
    if (error.kind === 'proxy') {
      return 'Private ESPN cookie sync only works on a local host with the import proxy. On this public site, paste the roster or upload a screenshot instead.'
    }
    if (error.kind === 'unavailable') {
      return 'This site could not load that ESPN league from the browser. Paste the roster or upload a screenshot to keep going.'
    }
    if (error.kind === 'not-found') {
      return 'ESPN could not find that league. Check the League ID or URL, or paste the roster below.'
    }
  }
  return 'Could not load that ESPN league. Paste the roster or upload a screenshot to keep going.'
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
  const [savedSync, setSavedSync] = useState<LeagueSyncState>(() => loadLeagueSync())
  const [platform, setPlatform] = useState<Platform>(savedSync.last?.platform ?? 'sleeper')
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null)
  const [host, setHost] = useState<LeagueApiHost>(STATIC_HOST)
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(savedSync.last?.lastError ?? null)

  useEffect(() => {
    void probeLeagueApiHost().then(setHost)
  }, [])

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

  async function syncAgain() {
    if (!savedSync.last) return
    setSyncBusy(true)
    setSyncError(null)
    try {
      const result = await resyncSavedLeague(savedSync.last)
      setSavedSync(loadLeagueSync())
      onImport(result)
    } catch (err) {
      const next = loadLeagueSync()
      setSavedSync(next)
      setSyncError(err instanceof Error ? err.message : 'Could not sync that league again.')
    } finally {
      setSyncBusy(false)
    }
  }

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
            <p>
              Sleeper and public ESPN leagues sync from here. Private ESPN and Yahoo leagues use paste or a screenshot.
              No simulator login, and we never ask for your ESPN or Yahoo password.
            </p>
          </div>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>
        {savedSync.last && (
          <SyncAgainCard
            saved={savedSync}
            busy={syncBusy}
            error={syncError}
            onSync={() => void syncAgain()}
          />
        )}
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
          <SleeperTab
            saved={savedSync.sleeper}
            onImport={(result) => {
              setSavedSync(loadLeagueSync())
              onImport(result)
            }}
            onScreenshot={() => setPlatform('screenshot')}
          />
        )}
        {platform === 'espn' && (
          <EspnTab
            slots={slots}
            scoring={scoring}
            hostAvailable={host.available}
            saved={savedSync.espn}
            onImport={(result) => {
              setSavedSync(loadLeagueSync())
              onImport(result)
            }}
            onScreenshot={() => setPlatform('screenshot')}
          />
        )}
        {platform === 'yahoo' && (
          <YahooTab
            slots={slots}
            scoring={scoring}
            host={host}
            onImport={onImport}
            onScreenshot={() => setPlatform('screenshot')}
          />
        )}
        {platform === 'screenshot' && (
          <ScreenshotImport slots={slots} scoring={scoring} onImport={onImport} incomingFile={screenshotFile} />
        )}
      </div>
    </div>
  )
}

function SyncAgainCard({
  saved,
  busy,
  error,
  onSync,
}: {
  saved: LeagueSyncState
  busy: boolean
  error: string | null
  onSync: () => void
}) {
  if (!saved.last) return null
  return (
    <div className="sync-again-card">
      <div>
        <p className="sync-again-label">Last synced {leagueSyncLabel(saved.last)}</p>
        <p className="hint">
          {formatSyncedAt(saved.last.syncedAt)}
          {saved.last.platform === 'sleeper' ? ` · @${saved.last.username}` : ` · League ${saved.last.leagueId}`}
        </p>
      </div>
      <button className="primary" type="button" disabled={busy} onClick={onSync}>
        {busy ? 'Syncing…' : 'Sync again'}
      </button>
      {error && <p className="form-error">{error}</p>}
    </div>
  )
}

function SleeperTab({
  saved,
  onImport,
  onScreenshot,
}: {
  saved: LeagueSyncState['sleeper']
  onImport: (result: ImportResult) => void
  onScreenshot: () => void
}) {
  const [username, setUsername] = useState(saved?.username || loadSavedSleeperUsername())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [season, setSeason] = useState<string | null>(null)
  const [leagues, setLeagues] = useState<SleeperLeague[]>([])
  const [userId, setUserId] = useState<string | null>(saved?.userId ?? null)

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
      onImport(await importSleeperLeague({
        username: username.trim() || saved?.username || '',
        userId,
        leagueId: league.league_id,
        leagueName: league.name,
        season: season || league.season,
      }))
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
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void lookup()
          }}
          placeholder="e.g. ffballers"
        />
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
      Upload Screenshot
    </button>
  )
}

function PasteRosterBlock({
  title,
  hint,
  paste,
  setPaste,
  pasteStats,
  pasteError,
  placeholder,
  buttonLabel,
  onImport,
}: {
  title: string
  hint: string
  paste: string
  setPaste: (value: string) => void
  pasteStats: { matched: number; unmatched: number } | null
  pasteError: string | null
  placeholder: string
  buttonLabel: string
  onImport: () => void
}) {
  return (
    <div className="paste-block">
      <h3>{title}</h3>
      <p className="hint">{hint}</p>
      <textarea value={paste} onChange={(event) => setPaste(event.target.value)} placeholder={placeholder} />
      {pasteStats && <p className="paste-preview">{previewLabel(pasteStats)}</p>}
      <button className="primary" onClick={onImport}>{buttonLabel}</button>
      {pasteError && <p className="form-error">{pasteError}</p>}
    </div>
  )
}

function EspnTab({
  slots,
  scoring,
  hostAvailable,
  saved,
  onImport,
  onScreenshot,
}: {
  slots: SlotCounts
  scoring: ScoringSettings
  hostAvailable: boolean
  saved: LeagueSyncState['espn']
  onImport: (result: ImportResult) => void
  onScreenshot: () => void
}) {
  const [leagueInput, setLeagueInput] = useState(saved?.leagueId ?? '')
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
  const usedCookies = Boolean(hostAvailable && espnS2.trim() && swid.trim())

  async function lookup() {
    setBusy(true)
    setError(null)
    setLeague(null)
    try {
      setLeague(await fetchEspnLeague(leagueInput, usedCookies ? espnS2 : '', usedCookies ? swid : '', {
        allowProxy: hostAvailable,
      }))
    } catch (err) {
      setError(espnLookupMessage(err, usedCookies, hostAvailable))
    } finally {
      setBusy(false)
    }
  }

  async function importTeam(team: EspnTeam) {
    if (!league) return
    setBusy(true)
    setError(null)
    try {
      onImport(await importEspnTeam({
        leagueId: league.leagueId,
        teamId: team.id,
        espnS2: usedCookies ? espnS2 : '',
        swid: usedCookies ? swid : '',
        allowProxy: hostAvailable,
      }))
    } catch (err) {
      setError(espnLookupMessage(err, usedCookies, hostAvailable))
    } finally {
      setBusy(false)
    }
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
        const preferred = league.preferredTeamId ?? saved?.teamId
        if (a.id === preferred) return -1
        if (b.id === preferred) return 1
        return 0
      })
    : []

  return (
    <div className="import-body">
      <p className="lede">
        Public ESPN leagues load with a League ID, same idea as a Sleeper username. No ESPN password.
      </p>
      <a className="ghost link-btn import-open-link" href="https://fantasy.espn.com/football/" target="_blank" rel="noreferrer">
        Open ESPN Fantasy
      </a>
      <ol className="import-steps">
        <li>Open your ESPN league or team page.</li>
        <li>Find <b>leagueId=</b> in the URL — that number is the League ID. You can paste the whole URL too.</li>
        <li>Tap Load ESPN league, then pick your team.</li>
      </ol>
      <label className="field">
        ESPN League ID or league URL
        <input
          value={leagueInput}
          onChange={(event) => setLeagueInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void lookup()
          }}
          placeholder="e.g. 899513 or paste the ESPN URL"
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
      {hostAvailable && (
        <>
          <button className="ghost private-toggle" onClick={() => setPrivateOpen((open) => !open)} aria-expanded={privateOpen}>
            {privateOpen ? 'Hide private league options' : 'Private league?'}
          </button>
          {privateOpen && (
            <div className="help-box private-box">
              <p>
                Private ESPN leagues cannot use a one-click ESPN login. Fastest path: paste the roster or upload a screenshot.
                You can also ask your commissioner to briefly set the league public.
              </p>
              <p>
                espn_s2 and SWID cookies only work on this local host with the import proxy.
                We never ask for your ESPN password.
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
                Use this only while the local import proxy is running.
              </p>
            </div>
          )}
        </>
      )}
      <button className="primary" disabled={busy} onClick={() => void lookup()}>
        {busy ? 'Loading ESPN…' : 'Load ESPN league'}
      </button>
      {error && <p className="form-error">{error}</p>}
      {league && (
        <div className="choice-list">
          <p className="hint">
            {league.name} · {league.season} · {(league.preferredTeamId ?? saved?.teamId) != null ? 'your team is highlighted' : 'pick your team'}
          </p>
          {teams.map((team) => {
            const mine = (league.preferredTeamId ?? saved?.teamId) === team.id
            return (
              <button key={team.id} className={`choice${mine ? ' mine' : ''}`} disabled={busy} onClick={() => void importTeam(team)}>
                <b>{team.name}{mine ? ' · Your team' : ''}</b>
                <small>{team.starters.length} matched starters</small>
              </button>
            )
          })}
        </div>
      )}
      <div className="help-box fallback-box">
        <h3>Private ESPN league?</h3>
        <p>
          {hostAvailable
            ? 'If the public League ID lookup is blocked, paste the roster or upload a screenshot. Cookie sync stays behind Private league on this local host.'
            : 'Sleeper and public ESPN sync directly today. Private ESPN leagues use Paste Roster or Upload Screenshot until backend sync is added. We never ask for your ESPN password.'}
        </p>
      </div>
      <PasteRosterBlock
        title="Paste Roster"
        hint="Copy straight from your ESPN team page and paste. Positions and junk strip automatically."
        paste={paste}
        setPaste={setPaste}
        pasteStats={pasteStats}
        pasteError={pasteError}
        placeholder={'QB Josh Allen\nRB Jahmyr Gibbs\nWR Puka Nacua'}
        buttonLabel="Import pasted ESPN roster"
        onImport={importPaste}
      />
      <ScreenshotShortcut onScreenshot={onScreenshot} />
    </div>
  )
}

function YahooTab({
  slots,
  scoring,
  host,
  onImport,
  onScreenshot,
}: {
  slots: SlotCounts
  scoring: ScoringSettings
  host: LeagueApiHost
  onImport: (result: ImportResult) => void
  onScreenshot: () => void
}) {
  const [paste, setPaste] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pasteStats = useMemo(() => pastePreview(paste), [paste])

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
        {host.yahooConfigured
          ? 'Connect Yahoo if this host has login set up, or paste the roster / upload a screenshot.'
          : 'Sleeper and public ESPN sync directly today. Yahoo leagues use Paste Roster or Upload Screenshot until backend sync is added.'}
      </p>
      <a className="ghost link-btn import-open-link" href="https://football.fantasysports.yahoo.com/" target="_blank" rel="noreferrer">
        Open Yahoo Fantasy
      </a>
      <ol className="import-steps">
        <li>Open your team.</li>
        <li>Copy your roster, or grab a screenshot.</li>
        <li>Paste below, or upload the screenshot.</li>
      </ol>
      {host.yahooConfigured ? (
        <a className="ghost link-btn" href="/api/yahoo/start">Connect Yahoo</a>
      ) : (
        <p className="hint">
          {host.available
            ? 'Yahoo login isn’t configured on this host yet. Paste or screenshot is the quick path.'
            : 'Yahoo login isn’t on this public site yet. Paste the roster or upload a screenshot and you’re in.'}
        </p>
      )}
      <PasteRosterBlock
        title="Paste Roster"
        hint="Slot labels like QB, W/R/T, DEF, BN, and IR are stripped automatically."
        paste={paste}
        setPaste={setPaste}
        pasteStats={pasteStats}
        pasteError={error}
        placeholder={'QB  Josh Allen  BUF\nRB  Jahmyr Gibbs  DET\nW/R/T  Puka Nacua  LAR\nDEF  Chiefs  KC'}
        buttonLabel="Import Yahoo roster"
        onImport={importPaste}
      />
      <ScreenshotShortcut onScreenshot={onScreenshot} />
    </div>
  )
}
