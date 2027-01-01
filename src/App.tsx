import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ImportModal } from './components/ImportModal'
import type { ImportResult } from './lib/importLineup'
import { InjuryBadge } from './components/InjuryBadge'
import { ModeSwitcher, type SimMode } from './components/ModeSwitcher'
import { PlayerAvatar } from './components/PlayerAvatar'
import { PlayerCompare } from './components/PlayerCompare'
import { Rankings } from './components/Rankings'
import { ProModal } from './components/ProModal'
import { SponsorModal } from './components/SponsorModal'
import { SupportPopup } from './components/SupportPopup'
import { TnfBanner } from './components/TnfBanner'
import { isLiveOffer, monetization } from './config/monetization'
import { PLAYERS, playerById, playerCatalogRevision, playerCount, skillCount } from './data/players'
import { teamsOnBye } from './data/schedule'
import { teamLabel } from './data/teams'
import { loadEmailSignup, submitEmailSignup } from './lib/emailCapture'
import { pts, pct, signed } from './lib/format'
import { INJURY_LABELS, injuryFor, isPlayerUnavailable, isUnavailable, refreshInjuries } from './lib/injuries'
import {
  DEFAULT_SLOTS,
  ROSTER_PRESETS,
  SLOT_LIMITS,
  SLOT_TYPE_HINTS,
  SLOT_TYPE_LABELS,
  SLOT_TYPES,
  detectPreset,
  emptyLineup,
  findSlotForPlayer,
  firstOpenSlot,
  lineupPlayerIds,
  remapLineup,
  rosterSummary,
  slotEligible,
  slotInstances,
  slotTotal,
} from './lib/lineup'
import { matchupLabel } from './lib/matchup'
import { resyncSavedLeague } from './lib/leagueResync'
import { formatSyncedAt, leagueSyncLabel, loadLeagueSync, type LeagueSyncState } from './lib/leagueSync'
import { hydrateScheduleFromCache, hubCurrentWeek, isTeamGameComplete, syncLiveNflSchedule } from './lib/nflSchedule'
import { hydrateLiveActualsFromCache, liveActualsRevision, syncWeekActuals } from './lib/liveActuals'
import { hydrateLiveProjectionsFromCache, liveProjectionRevision, projectionFeedStatus, syncWeekProjections } from './lib/liveProjections'
import { hydratePlayerCatalogFromCache, isPracticeSquad, syncPlayerCatalog } from './lib/playerCatalog'
import { loadState, saveState, shareUrl, urlHasExplicitWeek } from './lib/persist'
import { remainingWeeks } from './lib/rankings'
import { positionClass, positionLabel } from './lib/positions'
import { autoFillLineup, projectPool, summarizeLineup } from './lib/projections'
import { COMPARE_FROM_RANKINGS_MAX } from './lib/rankings'
import { presetSettings, scoringLabel } from './lib/scoring'
import { challengeText, downloadCanvas, drawShareCard, publicMatchupUrl, sharePostText, xIntentUrl, type ShareCardInput } from './lib/shareCard'
import { runHeadToHead } from './lib/simulation'
import { verdictFor } from './lib/verdict'
import type {
  AppState,
  InjuryRecord,
  LineupMap,
  PlayerProjection,
  PosFilter,
  Position,
  RosterPreset,
  ScoringSettings,
  SlotCounts,
  SlotType,
  SortKey,
} from './lib/types'

type Board = 'you' | 'opp'
type MobileTab = 'lineup' | 'players' | 'outlook' | 'matchup'

const POS_FILTERS: PosFilter[] = ['ALL', 'QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DST']

function cloneState(state: AppState): AppState {
  return {
    ...state,
    slots: { ...state.slots },
    scoring: { ...state.scoring },
    lineup: { ...state.lineup },
    opponent: { ...state.opponent },
  }
}

function PosPill({ pos }: { pos: string }) {
  return <span className={`pos-pill pos-${positionClass(pos)}`}>{positionLabel(pos)}</span>
}

export default function App() {
  const weekPinnedRef = useRef(urlHasExplicitWeek())
  const [seasonYear, setSeasonYear] = useState(2026)
  const [scheduleRevision, setScheduleRevision] = useState(0)
  const [catalogRevision, setCatalogRevision] = useState(() => {
    hydratePlayerCatalogFromCache()
    hydrateLiveProjectionsFromCache()
    hydrateLiveActualsFromCache()
    return playerCatalogRevision()
  })
  const [projectionRevision, setProjectionRevision] = useState(() => liveProjectionRevision())
  const [state, setState] = useState<AppState>(() => {
    hydrateScheduleFromCache()
    return loadState()
  })
  const [board, setBoard] = useState<Board>('you')
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL')
  const [sortKey, setSortKey] = useState<SortKey>('proj')
  const [slotsOpen, setSlotsOpen] = useState(false)
  const [scoringOpen, setScoringOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [mobileTab, setMobileTab] = useState<MobileTab>('lineup')
  const [toast, setToast] = useState<string | null>(null)
  const [simSeed, setSimSeed] = useState(2026)
  const [importOpen, setImportOpen] = useState(false)
  const [leagueSync, setLeagueSync] = useState<LeagueSyncState>(() => loadLeagueSync())
  const [syncBusy, setSyncBusy] = useState(false)
  const [proOpen, setProOpen] = useState(false)
  const [sponsorOpen, setSponsorOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [methodOpen, setMethodOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [emailSaved, setEmailSaved] = useState(() => Boolean(loadEmailSignup()))
  const [liveInjuries, setLiveInjuries] = useState<Record<string, InjuryRecord> | null>(null)
  const [simMode, setSimMode] = useState<SimMode>('lineup')
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false)
  const [rankCompareIds, setRankCompareIds] = useState<string[]>([])
  const [comparePresetIds, setComparePresetIds] = useState<string[] | null>(null)
  const weekStripRef = useRef<HTMLDivElement>(null)
  const shareCanvasRef = useRef<HTMLCanvasElement>(null)

  const projections = useMemo(
    () => {
      void scheduleRevision
      void catalogRevision
      void projectionRevision
      void liveInjuries
      return projectPool(state.week, state.scoring)
    },
    [state.week, state.scoring, scheduleRevision, catalogRevision, projectionRevision, liveInjuries],
  )
  const slots = useMemo(() => slotInstances(state.slots), [state.slots])
  const activeLineup = board === 'you' ? state.lineup : state.opponent
  const summary = useMemo(
    () => summarizeLineup(state.lineup, state.slots, projections),
    [state.lineup, state.slots, projections],
  )
  const oppSummary = useMemo(
    () => summarizeLineup(state.opponent, state.slots, projections),
    [state.opponent, state.slots, projections],
  )

  const youIds = useMemo(() => lineupPlayerIds(state.lineup, state.slots), [state.lineup, state.slots])
  const oppIds = useMemo(() => lineupPlayerIds(state.opponent, state.slots), [state.opponent, state.slots])
  const sim = useMemo(() => {
    if (youIds.length === 0 || oppIds.length === 0) return null
    return runHeadToHead(youIds, oppIds, projections, 10000, simSeed)
  }, [youIds, oppIds, projections, simSeed])
  const verdict = sim ? verdictFor(sim.winProb) : null

  useEffect(() => {
    saveState(state, { persistWeek: weekPinnedRef.current })
  }, [state])

  useEffect(() => {
    let cancelled = false

    const applyCurrentWeek = (week: number) => {
      if (weekPinnedRef.current) return
      setState((current) => (current.week === week ? current : { ...current, week }))
    }

    const refreshLiveWeek = () => {
      void syncLiveNflSchedule()
        .then((result) => {
          if (cancelled) return
          setSeasonYear(result.seasonYear)
          setScheduleRevision((value) => value + 1)
          applyCurrentWeek(result.currentWeek)
          return Promise.all([
            syncWeekProjections(remainingWeeks(result.currentWeek)),
            syncWeekActuals([result.currentWeek]),
          ])
        })
        .then((changed) => {
          if (!cancelled && changed?.some(Boolean)) setProjectionRevision(liveProjectionRevision() + liveActualsRevision())
        })
        .catch(() => {
          applyCurrentWeek(hubCurrentWeek())
        })
    }

    refreshLiveWeek()

    const onResume = () => {
      if (document.visibilityState === 'hidden') return
      refreshLiveWeek()
      void refreshInjuries()
        .then((records) => {
          if (!cancelled) setLiveInjuries(records)
        })
        .catch(() => {
          // Snapshot tags stay on screen if the live injury refresh fails.
        })
    }

    document.addEventListener('visibilitychange', onResume)
    window.addEventListener('pageshow', onResume)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onResume)
      window.removeEventListener('pageshow', onResume)
    }
  }, [])

  useEffect(() => {
    document.title = `Week ${state.week} Start or Sit — Who Should I Start? | Fantasy Football Lineup Simulator`
  }, [state.week])

  useEffect(() => {
    let cancelled = false
    void Promise.all([
      syncWeekProjections(remainingWeeks(state.week)),
      syncWeekActuals([state.week]),
    ])
      .then((changed) => {
        if (!cancelled && changed.some(Boolean)) setProjectionRevision(liveProjectionRevision() + liveActualsRevision())
      })
      .catch(() => {
        // Bundled fallback projections stay in place if the live week feed fails.
      })
    return () => {
      cancelled = true
    }
  }, [state.week])

  useEffect(() => {
    let cancelled = false
    void syncPlayerCatalog()
      .then(() => {
        if (!cancelled) setCatalogRevision(playerCatalogRevision())
        void Promise.all([
          syncWeekProjections(remainingWeeks(hubCurrentWeek())),
          syncWeekActuals([hubCurrentWeek()]),
        ]).then((changed) => {
          if (!cancelled && changed.some(Boolean)) setProjectionRevision(liveProjectionRevision() + liveActualsRevision())
        })
        return refreshInjuries()
      })
      .then((records) => {
        if (!cancelled) setLiveInjuries(records)
      })
      .catch(() => {
        void refreshInjuries()
          .then((records) => {
            if (!cancelled) setLiveInjuries(records)
          })
          .catch(() => {
            // Snapshot tags stay on screen if the live injury refresh fails.
          })
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const active = weekStripRef.current?.querySelector('.week.active')
    active?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [state.week])

  function update(patch: Partial<AppState> | ((current: AppState) => AppState)) {
    setState((current) => (typeof patch === 'function' ? patch(cloneState(current)) : { ...cloneState(current), ...patch }))
  }

  function setLineup(next: LineupMap, target: Board = board) {
    update((current) => {
      if (target === 'you') current.lineup = next
      else current.opponent = next
      return current
    })
  }

  function applySlots(nextSlots: SlotCounts) {
    update((current) => {
      current.slots = nextSlots
      current.lineup = remapLineup(current.lineup, nextSlots)
      current.opponent = remapLineup(current.opponent, nextSlots)
      return current
    })
    setSelectedSlot(null)
    setPosFilter('ALL')
    setQuery('')
  }

  function changeSlotCount(type: SlotType, delta: number) {
    const { min, max } = SLOT_LIMITS[type]
    const next = { ...state.slots, [type]: Math.min(max, Math.max(min, state.slots[type] + delta)) }
    if (slotTotal(next) === 0) return
    applySlots(next)
  }

  function assignPlayer(playerId: string) {
    const player = playerById(playerId)
    if (!player) return
    const lineup = { ...activeLineup }
    const existing = findSlotForPlayer(lineup, playerId, state.slots)
    const target =
      selectedSlot && slots.find((slot) => slot.id === selectedSlot && slotEligible(slot.type, player.pos))
        ? selectedSlot
        : firstOpenSlot(lineup, player, state.slots)

    if (existing && !selectedSlot) {
      lineup[existing] = null
      setLineup(lineup)
      return
    }
    if (!target) {
      setToast(`No open ${player.pos} slot`)
      return
    }
    const displaced = lineup[target]
    if (existing && existing !== target) {
      lineup[existing] = displaced && displaced !== playerId ? displaced : null
    }
    lineup[target] = playerId
    setLineup(lineup)
    const nextOpen = slotInstances(state.slots).find((slot) => !lineup[slot.id])
    setSelectedSlot(nextOpen?.id ?? null)
    if (nextOpen) {
      setPosFilter(nextOpen.type === 'FLEX' || nextOpen.type === 'SF' ? 'FLEX' : nextOpen.type)
    } else {
      setPosFilter('ALL')
    }
  }

  const unavailableIds = useMemo(() => {
    void catalogRevision
    void scheduleRevision
    const ids = new Set<string>()
    for (const player of PLAYERS) {
      if (
        isPlayerUnavailable(player.id) ||
        isUnavailable(injuryFor(player.id, liveInjuries).status) ||
        isTeamGameComplete(player.team, state.week)
      ) ids.add(player.id)
    }
    return ids
  }, [liveInjuries, catalogRevision, scheduleRevision, state.week])

  const filteredPlayers = useMemo(() => {
    void catalogRevision
    const selected = selectedSlot ? slots.find((slot) => slot.id === selectedSlot) : null
    const needle = query.trim().toLowerCase()
    const rows = PLAYERS.filter((player) => {
      if (selected && !slotEligible(selected.type, player.pos)) return false
      if (posFilter === 'FLEX' && !['RB', 'WR', 'TE'].includes(player.pos)) return false
      if (posFilter !== 'ALL' && posFilter !== 'FLEX' && player.pos !== posFilter) return false
      if (!needle && unavailableIds.has(player.id)) return false
      if (!needle) return true
      const injury = injuryFor(player.id, liveInjuries)
      return (
        player.name.toLowerCase().includes(needle) ||
        player.team.toLowerCase().includes(needle) ||
        teamLabel(player.team).toLowerCase().includes(needle) ||
        injury.status.toLowerCase().includes(needle) ||
        INJURY_LABELS[injury.status].toLowerCase().includes(needle)
      )
    })
    rows.sort((a, b) => {
      const pa = projections.get(a.id)
      const pb = projections.get(b.id)
      if (!pa || !pb) return 0
      if (sortKey === 'ceiling') return pb.ceiling - pa.ceiling
      if (sortKey === 'matchup') return (pb.oppRank ?? 0) - (pa.oppRank ?? 0)
      return pb.points - pa.points
    })
    return rows
  }, [query, posFilter, sortKey, projections, selectedSlot, slots, liveInjuries, catalogRevision, unavailableIds])

  const byeTeams = useMemo(() => {
    void scheduleRevision
    return teamsOnBye(state.week)
  }, [state.week, scheduleRevision])
  const preset = detectPreset(state.slots)

  async function copyText(text: string, ok: string) {
    try {
      await navigator.clipboard.writeText(text)
      setToast(ok)
    } catch {
      setToast('Copy failed')
    }
  }

  function shareInput(): ShareCardInput {
    const starters = slots.flatMap((slot) => {
      const id = state.lineup[slot.id]
      const proj = id ? projections.get(id) : null
      if (!proj) return []
      return [{ slot: slot.label, name: proj.player.name, pos: proj.player.pos, points: proj.points }]
    }).sort((a, b) => b.points - a.points)
    return {
      week: state.week,
      scoring: scoringLabel(state.scoring),
      winProb: sim?.winProb ?? null,
      verdict,
      youScore: summary.projected,
      oppScore: oppSummary.projected,
      floor: summary.floor,
      median: summary.median,
      ceiling: summary.ceiling,
      starters,
      matchupUrl: publicMatchupUrl(new URL(shareUrl(state)).search),
    }
  }

  async function challengeOpponent() {
    await copyText(challengeText(shareInput()), 'Challenge copied for the group chat')
  }

  function openShareCard() {
    setShareOpen(true)
    window.requestAnimationFrame(() => {
      if (shareCanvasRef.current) drawShareCard(shareCanvasRef.current, shareInput())
    })
  }

  function applyImport(result: ImportResult) {
    update((current) => {
      current.slots = result.slots
      current.scoring = result.scoring
      current.lineup = result.lineup
      current.opponent = remapLineup(current.opponent, result.slots)
      return current
    })
    setImportOpen(false)
    setSimMode('lineup')
    setBoard('you')
    setMobileTab('lineup')
    const extra = result.unmatched.length > 0 ? ` · ${result.unmatched.length} unmatched` : ''
    setLeagueSync(loadLeagueSync())
    setToast(`${result.source} imported${extra}`)
  }

  async function syncSavedLeague() {
    if (!leagueSync.last || syncBusy) return
    setSyncBusy(true)
    try {
      const result = await resyncSavedLeague(leagueSync.last)
      applyImport(result)
    } catch (err) {
      setLeagueSync(loadLeagueSync())
      setToast(err instanceof Error ? err.message : 'Could not sync that league again.')
    } finally {
      setSyncBusy(false)
    }
  }

  function chooseMode(mode: SimMode) {
    setSimMode(mode)
    if (mode === 'lineup') setMobileTab('lineup')
    window.requestAnimationFrame(() => {
      const targetId = mode === 'player' ? 'player-compare' : mode === 'rankings' ? 'rankings' : 'lineup-workflow'
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  function toggleRankCompare(playerId: string) {
    setRankCompareIds((current) => {
      if (current.includes(playerId)) return current.filter((id) => id !== playerId)
      if (current.length >= COMPARE_FROM_RANKINGS_MAX) return current
      return [...current, playerId]
    })
  }

  function openRankCompare() {
    if (rankCompareIds.length === 0) return
    setComparePresetIds([...rankCompareIds])
    chooseMode('player')
  }

  async function onEmailSubmit(event: FormEvent) {
    event.preventDefault()
    const value = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setToast('Enter a valid email')
      return
    }
    try {
      await submitEmailSignup(value)
      setEmailSaved(true)
      setToast('You are on the list for the playoff cheat sheet')
    } catch {
      setEmailSaved(true)
      setToast('Saved on this device. The simulator stays free either way.')
    }
  }

  return (
    <>
      <TnfBanner week={state.week} scheduleRevision={scheduleRevision} />
      <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">FF</span>
          <div className="brand-copy">
            <strong>
              <span className="brand-full">Fantasy Football Lineup Simulator</span>
              <span className="brand-line-1">Fantasy Football</span>
              <span className="brand-line-2">Lineup Simulator</span>
            </strong>
            <em>{seasonYear} · Week {state.week}</em>
          </div>
        </div>
        <button className="go-pro go-pro-mobile" type="button" onClick={() => setProOpen(true)}>Go Pro</button>
        <div className="week-strip" role="tablist" aria-label="NFL week" ref={weekStripRef}>
          {Array.from({ length: 18 }, (_, index) => index + 1).map((week) => (
            <button
              key={week}
              className={week === state.week ? 'week active' : 'week'}
              onClick={() => {
                weekPinnedRef.current = true
                update({ week })
              }}
            >
              {week}
            </button>
          ))}
        </div>
        <div className="top-actions">
          <div className="seg">
            {(['ppr', 'half', 'standard'] as const).map((presetName) => (
              <button
                key={presetName}
                className={state.scoring.preset === presetName ? 'on' : ''}
                onClick={() =>
                  update({
                    scoring: { ...presetSettings(presetName), tePremium: state.scoring.tePremium },
                  })
                }
              >
                {presetName === 'ppr' ? 'PPR' : presetName === 'half' ? 'Half' : 'Std'}
              </button>
            ))}
          </div>
          <button
            className={state.scoring.tePremium ? 'ghost on-toggle' : 'ghost'}
            onClick={() => update({ scoring: { ...state.scoring, tePremium: !state.scoring.tePremium } })}
          >
            TE+
          </button>
          <button className="ghost desktop-header-btn" onClick={() => setScoringOpen((open) => !open)}>
            Custom scoring
          </button>
          <button className="import-btn desktop-header-btn" onClick={() => { setSimMode('lineup'); setImportOpen(true) }}>Import / Sync</button>
          <button className="go-pro go-pro-desktop" type="button" onClick={() => setProOpen(true)}>Go Pro</button>
        </div>
        <div className="mobile-header-more">
          <button
            className={headerMoreOpen ? 'ghost on-toggle' : 'ghost'}
            type="button"
            aria-expanded={headerMoreOpen}
            onClick={() => setHeaderMoreOpen((open) => !open)}
          >
            Scoring & Import
          </button>
          {headerMoreOpen ? (
            <div className="mobile-header-more-panel">
              <button className="ghost" type="button" onClick={() => setScoringOpen((open) => !open)}>
                Custom scoring
              </button>
              <button className="import-btn" type="button" onClick={() => { setSimMode('lineup'); setImportOpen(true) }}>
                Import / Sync
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {scoringOpen && (
        <ScoringPanel
          scoring={state.scoring}
          onChange={(scoring) => update({ scoring })}
        />
      )}

      <ModeSwitcher mode={simMode} onChange={chooseMode} />

      {simMode === 'player' ? (
        <div id="player-compare">
          <PlayerCompare
            week={state.week}
            scoring={state.scoring}
            projections={projections}
            liveInjuries={liveInjuries}
            unavailableIds={unavailableIds}
            presetIds={comparePresetIds}
            catalogRevision={catalogRevision}
          />
        </div>
      ) : simMode === 'rankings' ? (
        <Rankings
          week={state.week}
          scoring={state.scoring}
          liveInjuries={liveInjuries}
          compareIds={rankCompareIds}
          onToggleCompare={toggleRankCompare}
          scheduleRevision={scheduleRevision}
          catalogRevision={catalogRevision}
          projectionRevision={projectionRevision}
        />
      ) : (
      <>
      <section className="import-bar" id="lineup-workflow" aria-label="Import or sync your roster">
        <div className="import-bar-copy">
          <p className="eyebrow">Week {state.week} · No manual rebuild required</p>
          <h2>Import / Sync Your Roster — ESPN, Sleeper & Yahoo</h2>
          <p className="lede">
            Sleeper username or a public ESPN League ID gets you in fast. Private ESPN and Yahoo leagues paste or screenshot.
          </p>
          {leagueSync.last && (
            <div className="import-sync-row">
              <p className="hint">
                Last synced {leagueSyncLabel(leagueSync.last)} · {formatSyncedAt(leagueSync.last.syncedAt)}
                {leagueSync.last.lastError ? ` · ${leagueSync.last.lastError}` : ''}
              </p>
              <button className="ghost" type="button" disabled={syncBusy} onClick={() => void syncSavedLeague()}>
                {syncBusy ? 'Syncing…' : 'Sync again'}
              </button>
            </div>
          )}
          <div className="platform-badges" aria-label="Supported platforms">
            <span className="platform-badge espn">ESPN</span>
            <span className="platform-badge sleeper">Sleeper</span>
            <span className="platform-badge yahoo">Yahoo</span>
          </div>
        </div>
        <button className="import-btn import-btn-lg" onClick={() => setImportOpen(true)}>
          Import League / Roster
        </button>
      </section>

      <section className="hero">
        <div>
          <p className="eyebrow">Week {state.week} · {scoringLabel(state.scoring)}</p>
          <h1>Build any lineup. See the week before it happens.</h1>
          <p className="lede">
            Who should I start? Use start or sit compares or a full lineup simulation.
            {' '}{playerCount()} real 2026 players, current injury tags, official byes, and defense-vs-position ranks.
            {byeTeams.length > 0 ? ` On bye: ${byeTeams.join(', ')}.` : ' Every team plays this week.'}
            {' '}No login required.
          </p>
          <div className="hero-actions" style={{ marginTop: 14 }}>
            <button className="primary" onClick={openShareCard}>Share Result Card</button>
            <button className="ghost" onClick={() => void challengeOpponent()}>Challenge Your Opponent</button>
          </div>
        </div>
        {sim && verdict ? (
          <div className="verdict-hero">
            <WinGauge winProb={sim.winProb} tone={verdict.tone} />
            <div>
              <span className={`verdict-badge ${verdict.tone}`}>{verdict.label}</span>
              <div className="scoreline">{pts(summary.projected)} vs {pts(oppSummary.projected)}</div>
              <p className="lede">Win probability {pct(sim.winProb)} · Exp. margin {signed(sim.expectedMargin)}</p>
              <div className="spread">
                <RangeBar floor={summary.floor} median={summary.median} ceiling={summary.ceiling} />
                <small>Floor {pts(summary.floor)} · Median {pts(summary.median)} · Ceiling {pts(summary.ceiling)}</small>
              </div>
            </div>
          </div>
        ) : (
          <div className="winprob-empty">
            <p className="eyebrow">Win Probability</p>
            <h2>See your win probability here with each update you make in the simulator.</h2>
            <div className="hero-metrics subdued">
              <Metric label="Projected" value={pts(summary.projected)} accent />
              <Metric label="Floor 15%" value={pts(summary.floor)} />
              <Metric label="Median" value={pts(summary.median)} />
              <Metric label="Ceiling 85%" value={pts(summary.ceiling)} />
            </div>
          </div>
        )}
      </section>

      <nav className="mobile-tabs">
        {([
          ['lineup', 'Lineup'],
          ['players', 'Players'],
          ['outlook', 'Outlook'],
          ['matchup', 'H2H'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            className={mobileTab === id ? 'on' : ''}
            onClick={() => {
              setMobileTab(id)
              window.requestAnimationFrame(() => {
                document.querySelector('.mobile-tabs')?.scrollIntoView({ block: 'start' })
              })
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="layout">
        <section className={`panel lineup-panel ${mobileTab === 'lineup' ? 'show' : ''}`}>
          <div className="panel-head">
            <div>
              <h2>{board === 'you' ? 'Your lineup' : 'Opponent lineup'}</h2>
              <p>Week {state.week} · {rosterSummary(state.slots)}</p>
            </div>
            <div className="seg compact">
              <button className={board === 'you' ? 'on' : ''} onClick={() => setBoard('you')}>You</button>
              <button className={board === 'opp' ? 'on' : ''} onClick={() => setBoard('opp')}>Opp</button>
            </div>
          </div>

          <div className="quick-row">
            <button
              className="primary"
              onClick={() => {
                const filled = autoFillLineup(state.slots, projections, board === 'opp' ? new Set(youIds) : new Set(), unavailableIds)
                setLineup(filled)
                setSelectedSlot(null)
                setPosFilter('ALL')
                setToast(board === 'you' ? 'Best lineup loaded' : 'Opponent lineup generated')
              }}
            >
              {board === 'you' ? 'Auto-fill best lineup' : 'Auto-generate opponent'}
            </button>
            <button className="ghost" onClick={() => setLineup(emptyLineup(state.slots))}>Clear</button>
            <button className="ghost" onClick={() => setSlotsOpen((open) => !open)}>Roster slots</button>
            <button className="import-btn" onClick={() => setImportOpen(true)}>Import / Sync</button>
          </div>

          {slotsOpen && (
            <RosterPanel
              slots={state.slots}
              preset={preset}
              onPreset={(name) => applySlots({ ...ROSTER_PRESETS[name] })}
              onChange={changeSlotCount}
              onReset={() => applySlots({ ...DEFAULT_SLOTS })}
            />
          )}

          {summary.byes > 0 && board === 'you' && (
            <div className="bye-banner">Swap warning: {summary.byes} starter{summary.byes === 1 ? '' : 's'} on BYE this week, projected 0.0.</div>
          )}

          <div className="slot-list">
            {slots.map((slot) => {
              const id = activeLineup[slot.id]
              const proj = id ? projections.get(id) : null
              return (
                <button
                  key={slot.id}
                  className={`slot ${selectedSlot === slot.id ? 'selected' : ''} ${proj?.bye ? 'bye' : ''}`}
                  onClick={() => {
                    setSelectedSlot(slot.id)
                    setPosFilter(slot.type === 'FLEX' || slot.type === 'SF' ? 'FLEX' : slot.type)
                    setMobileTab('players')
                  }}
                >
                  <span className={`slot-tag pos-${positionClass(slot.type)}`}>{slot.label}</span>
                  {proj ? (
                    <>
                      <span className="slot-player">
                        <PosPill pos={proj.player.pos} />
                        <PlayerAvatar player={proj.player} size="compact" eager />
                        <span>
                          <b>
                            <span className="player-name">{proj.player.name}</span>
                            <InjuryBadge record={injuryFor(proj.player.id, liveInjuries)} compact />
                          </b>
                          <small>{proj.player.team} · {proj.player.pos === 'DST' ? 'D/ST' : proj.player.pos}</small>
                        </span>
                      </span>
                      <span className="slot-meta">
                        {proj.bye ? (
                          <em className="badge tough">BYE · swap</em>
                        ) : (
                          <em className={`badge ${proj.grade?.toLowerCase()}`}>{proj.grade} · {matchupLabel(proj)}</em>
                        )}
                        <strong>{pts(proj.points)}</strong>
                      </span>
                    </>
                  ) : (
                    <span className="slot-empty">Tap to add {slot.label}</span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="share-row">
            <button className="primary" onClick={openShareCard}>Share Result Card</button>
            <button className="ghost" onClick={() => void challengeOpponent()}>Challenge Your Opponent</button>
            <button className="ghost" onClick={() => copyText(shareUrl(state), 'Share link copied')}>
              Copy share link
            </button>
          </div>
        </section>

        <section className={`panel pool-panel ${mobileTab === 'players' ? 'show' : ''}`}>
          <div className="panel-head">
            <div>
              <h2>Player pool</h2>
              <p>Week {state.week} · {filteredPlayers.length} shown · {skillCount()} skill players</p>
              <p className="hint">{projectionFeedStatus(state.week).label}</p>
            </div>
            <select value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)}>
              <option value="proj">Projected pts</option>
              <option value="ceiling">Ceiling</option>
              <option value="matchup">Matchup</option>
            </select>
          </div>
          <input
            className="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search player or team"
          />
          <div className="filters">
            {POS_FILTERS.map((filter) => (
              <button
                key={filter}
                className={`${posFilter === filter ? 'on' : ''} ${filter !== 'ALL' ? `pos-${positionClass(filter)}` : ''}`.trim()}
                onClick={() => setPosFilter(filter)}
              >
                {filter === 'DST' ? 'D/ST' : filter}
              </button>
            ))}
          </div>
          <div className="player-list">
            {filteredPlayers.map((player) => {
              const proj = projections.get(player.id)
              if (!proj) return null
              const inYou = findSlotForPlayer(state.lineup, player.id, state.slots)
              const inOpp = findSlotForPlayer(state.opponent, player.id, state.slots)
              const injury = injuryFor(player.id, liveInjuries)
              return (
                <button
                  key={player.id}
                  className={`player-row ${injury.status !== 'ACT' ? 'injured' : ''} ${isUnavailable(injury.status) || player.team === 'FA' ? 'unavailable' : ''}`.trim()}
                  onClick={() => assignPlayer(player.id)}
                  title={injury.status === 'ACT' ? undefined : `${player.name}: ${INJURY_LABELS[injury.status]}${injury.bodyPart ? ` · ${injury.bodyPart}` : ''}`}
                >
                  <PosPill pos={player.pos} />
                  <PlayerAvatar player={player} size="compact" />
                  <span className="who">
                    <b>
                      <span className="player-name">{player.name}</span>
                    </b>
                    <small>
                      {player.team} · {player.pos === 'DST' ? 'D/ST' : player.pos}
                      {isPracticeSquad(player.id) ? <em className="injury-badge injury-ps">PS</em> : null}
                      <InjuryBadge record={injury} compact />
                    </small>
                  </span>
                  <span className="match">
                    {proj.bye ? <em className="badge tough">BYE</em> : <em className={`badge ${proj.grade?.toLowerCase()}`}>{matchupLabel(proj)}</em>}
                  </span>
                  <span className="nums">
                    {isUnavailable(injury.status) || player.team === 'FA' ? (
                      <>
                        <strong>—</strong>
                        <small>{player.team === 'FA' ? 'Released' : INJURY_LABELS[injury.status]}</small>
                      </>
                    ) : (
                      <>
                        <strong>{pts(proj.points)}</strong>
                        <small>ceil {pts(proj.ceiling)}</small>
                      </>
                    )}
                  </span>
                  <span className="add">{inYou || inOpp ? 'In' : '+'}</span>
                </button>
              )
            })}
          </div>
        </section>
      </main>

      <section className={`panel outlook ${mobileTab === 'outlook' || mobileTab === 'lineup' ? 'show-desktop' : ''} ${mobileTab === 'outlook' ? 'show' : ''}`}>
        <div className="panel-head">
          <div>
            <h2>Week {state.week} outlook</h2>
            <p>{summary.filled}/{summary.slots} slots filled</p>
          </div>
        </div>
        <div className="pos-bars">
          {(Object.entries(summary.byPos) as [Position, number][])
            .filter(([, value]) => value > 0)
            .map(([pos, value]) => (
              <div key={pos} className="pos-bar">
                <span>{pos === 'DST' ? 'D/ST' : pos}</span>
                <div><i style={{ width: `${Math.min(100, (value / Math.max(summary.projected, 1)) * 100)}%` }} /></div>
                <b>{pts(value)}</b>
              </div>
            ))}
        </div>
        <div className="breakdown">
          {slots.map((slot) => {
            const id = state.lineup[slot.id]
            const proj = id ? projections.get(id) : null
            if (!proj) return null
            const open = expanded === slot.id
            return (
              <article key={slot.id} className="break-card">
                <button className="break-head" onClick={() => setExpanded(open ? null : slot.id)}>
                  <span className={`slot-tag pos-${positionClass(slot.type)}`}>{slot.label}</span>
                  <b>
                    <span className="player-name">{proj.player.name}</span>
                    <InjuryBadge record={injuryFor(proj.player.id, liveInjuries)} compact />
                  </b>
                  <RangeBar floor={proj.floor} median={proj.median} ceiling={proj.ceiling} />
                  <strong>{pts(proj.points)}</strong>
                </button>
                {open && (
                  <div className="stat-grid">
                    <InjuryDetails record={injuryFor(proj.player.id, liveInjuries)} />
                    {proj.bye ? (
                      <p>On bye in Week {state.week}. Projection is 0.0 until you swap this player.</p>
                    ) : (
                      <StatBits proj={proj} />
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <section className={`panel matchup ${mobileTab === 'matchup' ? 'show' : ''}`}>
        <div className="panel-head">
          <div>
            <h2>Head-to-head simulator</h2>
            <p>10,000 client-side trials · Week {state.week} · same roster slots</p>
          </div>
          <button
            className="primary"
            onClick={() => {
              if (oppIds.length === 0) {
                setLineup(autoFillLineup(state.slots, projections, new Set(youIds), unavailableIds), 'opp')
              }
              setSimSeed((seed) => seed + 1)
              setToast('Simulation refreshed')
            }}
          >
            Run 10,000 trials
          </button>
        </div>
        <div className="h2h-grid">
          <div>
            <span>You</span>
            <strong>{pts(summary.projected)}</strong>
            <small>Floor {pts(summary.floor)} · Ceil {pts(summary.ceiling)}</small>
          </div>
          <div className="h2h-mid">
            {sim && verdict ? (
              <>
                <span className={`verdict-badge ${verdict.tone}`}>{verdict.label}</span>
                <b>{pct(sim.winProb)}</b>
                <span>win probability</span>
                <small>Exp. margin {signed(sim.expectedMargin)}</small>
              </>
            ) : (
              <span>Fill both lineups to simulate</span>
            )}
          </div>
          <div>
            <span>Opponent</span>
            <strong>{pts(oppSummary.projected)}</strong>
            <small>Floor {pts(oppSummary.floor)} · Ceil {pts(oppSummary.ceiling)}</small>
          </div>
        </div>
        {sim && (
        <>
          <div className="legend">
            <span><i className="you" /> You</span>
            <span><i className="opp" /> Opponent</span>
          </div>
          <DistChart sim={sim} />
        </>
      )}
        <div className="quick-row">
          <button
            className="ghost"
            onClick={() => {
              setBoard('opp')
              setMobileTab('lineup')
              setLineup(autoFillLineup(state.slots, projections, new Set(youIds), unavailableIds), 'opp')
            }}
          >
            Auto-generate opponent
          </button>
          <button className="ghost" onClick={() => setLineup(emptyLineup(state.slots), 'opp')}>Clear opponent</button>
          <button className="primary" onClick={openShareCard}>Share Result Card</button>
          <button className="ghost" onClick={() => void challengeOpponent()}>Challenge Your Opponent</button>
        </div>
        {sim && (isLiveOffer(monetization.playoffBreakdown) || isLiveOffer(monetization.tipJar)) && (
          <div className="post-sim-cta">
            {isLiveOffer(monetization.playoffBreakdown) && (
              <a
                className="primary link-btn"
                href={monetization.playoffBreakdown.url}
                target="_blank"
                rel="noreferrer"
              >
                {monetization.playoffBreakdown.postSimCta}
              </a>
            )}
            {isLiveOffer(monetization.tipJar) && (
              <a className="tip-link" href={monetization.tipJar.url} target="_blank" rel="noreferrer">
                {monetization.tipJar.label}
              </a>
            )}
          </div>
        )}
        <div className="slot-list" style={{ marginTop: 12 }}>
          {slots.map((slot) => {
            const you = state.lineup[slot.id] ? projections.get(state.lineup[slot.id] as string) : null
            const opp = state.opponent[slot.id] ? projections.get(state.opponent[slot.id] as string) : null
            if (!you && !opp) return null
            return (
              <div key={slot.id} className="slot">
                <span className={`slot-tag pos-${positionClass(slot.type)}`}>{slot.label}</span>
                <span className="slot-player h2h-slot-player">
                  {you && <PosPill pos={you.player.pos} />}
                  {you ? <PlayerAvatar player={you.player} size="compact" /> : null}
                  {opp ? <PlayerAvatar player={opp.player} size="compact" /> : null}
                  <span>
                    <b>
                      <span className="player-name">{you?.player.name ?? '—'}</span>
                      {you ? <InjuryBadge record={injuryFor(you.player.id, liveInjuries)} compact /> : null}
                      <span>vs</span>
                      <span className="player-name">{opp?.player.name ?? '—'}</span>
                      {opp ? <InjuryBadge record={injuryFor(opp.player.id, liveInjuries)} compact /> : null}
                    </b>
                    <small>{you ? pts(you.points) : '0.0'} · {opp ? pts(opp.points) : '0.0'}</small>
                  </span>
                </span>
              </div>
            )
          })}
        </div>
      </section>

      {isLiveOffer(monetization.playoffBreakdown) && (
        <aside className="partner-card playoff-offer">
          <div>
            <p className="eyebrow">Optional playoff help · {monetization.playoffBreakdown.priceLabel}</p>
            <h2>{monetization.playoffBreakdown.title}</h2>
            <p className="lede">{monetization.playoffBreakdown.description}</p>
          </div>
          <div className="playoff-offer-actions">
            <a
              className="primary link-btn"
              href={monetization.playoffBreakdown.url}
              target="_blank"
              rel="noreferrer"
            >
              {monetization.playoffBreakdown.cta}
            </a>
            {isLiveOffer(monetization.tipJar) && (
              <a className="tip-link" href={monetization.tipJar.url} target="_blank" rel="noreferrer">
                {monetization.tipJar.label}
              </a>
            )}
          </div>
        </aside>
      )}

      {monetization.partner.enabled && monetization.partner.mode === 'live' && (
        <aside className="partner-card">
          <div>
            <p className="eyebrow">{monetization.partner.live.eyebrow}</p>
            <h2>{monetization.partner.live.title}</h2>
            <p className="lede">{monetization.partner.live.body}</p>
          </div>
          {monetization.partner.live.href ? (
            <a className="ghost link-btn" href={monetization.partner.live.href} target="_blank" rel="noreferrer sponsored">
              {monetization.partner.live.cta}
            </a>
          ) : (
            <span className="ghost">{monetization.partner.live.cta}</span>
          )}
        </aside>
      )}

      {monetization.partner.enabled && monetization.partner.mode === 'invite' && (
        <aside className="partner-card sponsor-invite">
          <div>
            <p className="eyebrow">{monetization.partner.invite.badge}</p>
            <h2>{monetization.partner.invite.headline}</h2>
            <p className="lede">{monetization.partner.invite.pitch}</p>
            <ul className="sponsor-benefits">
              {monetization.partner.invite.benefits.map((benefit) => (
                <li key={benefit}>{benefit}</li>
              ))}
            </ul>
          </div>
          <button className="import-btn" onClick={() => setSponsorOpen(true)}>
            {monetization.partner.invite.cta}
          </button>
        </aside>
      )}

      <section className="email-bar">
        <div>
          <p className="eyebrow">Free playoff cheat sheet</p>
          <h2>Get the free Week 17/18 Playoff Start/Sit Cheat Sheet</h2>
          <p className="lede">
            Plus 2027 draft-season updates. The core simulator stays 100% free and fast — no login required.
          </p>
        </div>
        {emailSaved ? (
          <p className="lede">You are on the list on this device. Watch for the playoff cheat sheet and 2027 draft-season updates.</p>
        ) : (
          <form className="email-form" onSubmit={(event) => void onEmailSubmit(event)}>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              aria-label="Email for the free playoff cheat sheet"
              required
            />
            <button className="primary" type="submit">Get the cheat sheet</button>
          </form>
        )}
      </section>

      <section className="method-strip">
        <div>
          <h2>Trust & methodology</h2>
          <p className="lede">10,000-trial Monte Carlo · live NFL week and ESPN schedule · matchup variance model</p>
        </div>
        <button className="ghost" onClick={() => setMethodOpen((open) => !open)}>
          {methodOpen ? 'Hide details' : 'How projections work'}
        </button>
        {methodOpen && (
          <div className="method-pop">
            Weekly projections blend Sleeper’s public Rotowire feed and ESPN’s public weekly projections at equal weight, scored with your league settings.
            A 2026 weeks 10–16 PPR backtest found those two sources nearly tied, and the equal blend slightly more accurate than either alone.
            FantasyPros is not in the blend: its official API needs a key this site does not have, the public pages are not CORS-open to this origin, and FantasyPros terms restrict republishing site data.
            If one live feed is unavailable, the other source is used alone. If both fail, the simulator falls back to the bundled 2026 baseline scaled by defense-vs-position rank.
            Floor, median, and ceiling come from position-level variance. Head-to-head win probability is the
            share of 10,000 Monte Carlo trials your lineup wins. The simulator opens on the live NFL week and loads that week’s opponents from ESPN’s public scoreboard, with the built-in slate used only if the live feed is unavailable. The week strip still lets you inspect any other week.
            Injury tags refresh from ESPN’s public injury feed, retrying ESPN’s alternate host if needed. If ESPN is unavailable, Sleeper’s current tags are used, and a dated snapshot is used only if both feeds fail.
            Out, IR, PUP, suspended, exempt, and released players are left off projected lists, rankings, auto-fill, and start/sit. Search can still find them.
            Sleeper, ESPN, and Yahoo imports only read roster data you request.
          </div>
        )}
      </section>
      </>
      )}

      <footer>
        {seasonYear} season projection & simulation model. Live NFL week and ESPN matchups, with a built-in fallback slate, player pool, and defense ranks.
        League import uses Sleeper’s public API and public ESPN League IDs. Private ESPN and Yahoo leagues use roster paste or a screenshot.
        Slot counts, scoring, and both lineups persist in the URL and local storage. The week defaults to the live NFL week unless you pick another week or open a shared week link. Core simulator is free.
        {isLiveOffer(monetization.tipJar) && (
          <>
            {' '}
            <a className="tip-link" href={monetization.tipJar.url} target="_blank" rel="noreferrer">
              {monetization.tipJar.label}
            </a>
          </>
        )}
      </footer>
    </div>
      {simMode === 'rankings' && rankCompareIds.length > 0 ? (
        <div className="rank-compare-bar">
          <button className="primary" type="button" onClick={openRankCompare}>
            Compare {rankCompareIds.length} player{rankCompareIds.length === 1 ? '' : 's'} →
          </button>
        </div>
      ) : null}

      {toast && <div className="toast">{toast}</div>}

      {importOpen && (
        <ImportModal
          slots={state.slots}
          scoring={state.scoring}
          onClose={() => setImportOpen(false)}
          onImport={applyImport}
        />
      )}
      {proOpen && (
        <ProModal
          scoring={state.scoring}
          onClose={() => setProOpen(false)}
        />
      )}
      {sponsorOpen && (
        <SponsorModal
          onClose={() => setSponsorOpen(false)}
          onSubmitted={() => setToast('Partnership inquiry sent')}
        />
      )}
      <SupportPopup blocked={importOpen || proOpen || sponsorOpen || shareOpen} />
      {shareOpen && (
        <div className="modal-backdrop" onClick={() => setShareOpen(false)} role="presentation">
          <div className="modal share-modal" role="dialog" aria-modal="true" aria-labelledby="share-title" onClick={(event) => event.stopPropagation()}>
            <div className="panel-head">
              <div>
                <h2 id="share-title">Share Result Card</h2>
                <p>Download a sharp PNG, post the win probability to X, or challenge a league mate.</p>
              </div>
              <button className="ghost" onClick={() => setShareOpen(false)}>Close</button>
            </div>
            <div className="share-modal-body">
            <canvas ref={shareCanvasRef} className="share-preview" />
            <div className="quick-row">
              <button
                className="primary"
                onClick={() => {
                  if (!shareCanvasRef.current) return
                  drawShareCard(shareCanvasRef.current, shareInput())
                  downloadCanvas(shareCanvasRef.current, `lineup-simulator-week-${state.week}.png`)
                  setToast('Result card downloaded')
                }}
              >
                Download PNG
              </button>
              <button className="ghost" onClick={() => copyText(sharePostText(shareInput()), 'X post copied')}>
                Copy X Post
              </button>
              <a className="primary link-btn" href={xIntentUrl(sharePostText(shareInput()))} target="_blank" rel="noreferrer">
                Share to X
              </a>
              <button className="ghost" onClick={() => void challengeOpponent()}>Challenge Your Opponent</button>
            </div>
            <p className="share-copy">{sharePostText(shareInput())}</p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Metric({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={accent ? 'metric accent' : 'metric'}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function WinGauge({ winProb, tone }: { winProb: number; tone: 'good' | 'caution' | 'bad' }) {
  const radius = 68
  const circ = 2 * Math.PI * radius
  const offset = circ * (1 - Math.max(0, Math.min(1, winProb)))
  return (
    <div className="gauge" aria-label={`Win probability ${pct(winProb)}`}>
      <svg viewBox="0 0 168 168">
        <circle className="track" cx="84" cy="84" r={radius} />
        <circle className={`fill ${tone}`} cx="84" cy="84" r={radius} strokeDasharray={circ} strokeDashoffset={offset} />
      </svg>
      <div className="gauge-label">
        <div>
          <b>{pct(winProb)}</b>
          <span>win probability</span>
        </div>
      </div>
    </div>
  )
}

function RosterPanel({
  slots,
  preset,
  onPreset,
  onChange,
  onReset,
}: {
  slots: SlotCounts
  preset: RosterPreset
  onPreset: (name: Exclude<RosterPreset, 'custom'>) => void
  onChange: (type: SlotType, delta: number) => void
  onReset: () => void
}) {
  return (
    <div className="roster-panel">
      <div className="roster-presets">
        {([
          ['standard', 'Standard 9-slot'],
          ['threeWr', '3-WR'],
          ['twoFlex', '2-FLEX'],
          ['superflex', 'Superflex'],
        ] as const).map(([id, label]) => (
          <button key={id} className={preset === id ? 'on' : ''} onClick={() => onPreset(id)}>
            {label}
          </button>
        ))}
        <button className="ghost" onClick={onReset}>Reset</button>
      </div>
      <div className="steppers">
        {SLOT_TYPES.map((type) => (
          <div key={type} className="stepper">
            <div>
              <b>{SLOT_TYPE_LABELS[type]}</b>
              <small>{SLOT_TYPE_HINTS[type]}</small>
            </div>
            <div className="step-controls">
              <button onClick={() => onChange(type, -1)} aria-label={`Remove ${SLOT_TYPE_LABELS[type]}`}>−</button>
              <strong>{slots[type]}</strong>
              <button onClick={() => onChange(type, 1)} aria-label={`Add ${SLOT_TYPE_LABELS[type]}`}>+</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ScoringPanel({
  scoring,
  onChange,
}: {
  scoring: ScoringSettings
  onChange: (scoring: ScoringSettings) => void
}) {
  function set<K extends keyof ScoringSettings>(key: K, value: ScoringSettings[K]) {
    onChange({ ...scoring, preset: 'custom', [key]: value })
  }
  const fields: [keyof ScoringSettings, string, number][] = [
    ['passYd', 'Pass yd', 0.01],
    ['passTD', 'Pass TD', 1],
    ['passINT', 'INT', 1],
    ['rushYd', 'Rush yd', 0.01],
    ['rushTD', 'Rush TD', 1],
    ['recYd', 'Rec yd', 0.01],
    ['recTD', 'Rec TD', 1],
    ['rec', 'PPR', 0.5],
    ['fum', 'Fumble', 1],
  ]
  return (
    <section className="panel scoring-panel">
      <div className="panel-head">
        <div>
          <h2>Custom scoring</h2>
          <p>Every projection recalculates instantly</p>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={scoring.tePremium}
            onChange={(event) => onChange({ ...scoring, tePremium: event.target.checked })}
          />
          TE premium (+{scoring.teBonus})
        </label>
      </div>
      <div className="score-grid">
        {fields.map(([key, label, step]) => (
          <label key={String(key)}>
            {label}
            <input
              type="number"
              step={step}
              value={Number(scoring[key])}
              onChange={(event) => set(key, Number(event.target.value) as never)}
            />
          </label>
        ))}
      </div>
    </section>
  )
}

function RangeBar({ floor, median, ceiling }: { floor: number; median: number; ceiling: number }) {
  const max = Math.max(ceiling, 1)
  return (
    <span className="range">
      <i style={{ left: `${(floor / max) * 100}%`, width: `${Math.max(4, ((ceiling - floor) / max) * 100)}%` }} />
      <b style={{ left: `${(median / max) * 100}%` }} />
    </span>
  )
}

function InjuryDetails({ record }: { record: InjuryRecord }) {
  return (
    <div className="injury-detail">
      <span>Injury</span>
      <b>
        <InjuryBadge record={record} />
      </b>
      {record.note ? <p>{record.note}</p> : null}
    </div>
  )
}

function StatBits({ proj }: { proj: PlayerProjection }) {
  const s = proj.stats
  const pos = proj.player.pos
  const items: [string, string][] = []
  if (pos === 'QB' || s.passYds > 0) {
    items.push(['Pass yds', pts(s.passYds, 0)], ['Pass TD', pts(s.passTD)], ['INT', pts(s.passINT)])
  }
  if (pos !== 'K' && pos !== 'DST') {
    items.push(['Rush yds', pts(s.rushYds, 0)], ['Rush TD', pts(s.rushTD)])
    items.push(['Rec', pts(s.rec)], ['Rec yds', pts(s.recYds, 0)], ['Rec TD', pts(s.recTD)])
  }
  if (pos === 'K') {
    items.push(['FG 0-39', pts(s.fgShort)], ['FG 40-49', pts(s.fgMid)], ['FG 50+', pts(s.fgLong)], ['XP', pts(s.xp)])
  }
  if (pos === 'DST') {
    items.push(['Sacks', pts(s.sacks)], ['INT', pts(s.dstInt)], ['FR', pts(s.dstFR)], ['PA', pts(s.ptsAllowed, 0)])
  }
  items.push(['Matchup', `${proj.factor.toFixed(2)}x`], ['Floor', pts(proj.floor)], ['Ceiling', pts(proj.ceiling)])
  return (
    <>
      {items.map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{value}</b>
        </div>
      ))}
    </>
  )
}

function DistChart({ sim }: { sim: NonNullable<ReturnType<typeof runHeadToHead>> }) {
  const first = sim.youHist.findIndex((value, index) => value + sim.oppHist[index] > 0)
  const last = [...sim.youHist].map((value, index) => value + sim.oppHist[index]).reduce((acc, value, index) => (value > 0 ? index : acc), 0)
  const start = Math.max(0, first)
  const end = Math.max(start, last)
  const you = sim.youHist.slice(start, end + 1)
  const opp = sim.oppHist.slice(start, end + 1)
  const max = Math.max(...you, ...opp, 1)
  const width = 640
  const height = 196
  const gap = 6
  const barW = (width - 24 - gap * you.length) / Math.max(you.length, 1)
  const axisStart = sim.binStart + start * sim.binSize
  const axisEnd = sim.binStart + (end + 1) * sim.binSize
  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Overlapping score distribution">
      {you.map((value, index) => {
        const h = (value / max) * 140
        const oh = (opp[index] / max) * 140
        const x = 12 + index * (barW + gap)
        return (
          <g key={index}>
            <rect x={x} y={150 - oh} width={barW} height={oh} rx="3" fill="#00FFF9" opacity="0.45" />
            <rect x={x} y={150 - h} width={barW} height={h} rx="3" fill="#34d399" opacity="0.55" />
          </g>
        )
      })}
      <text x="12" y="180" fill="#c5d0de" fontSize="14">
        {Math.round(axisStart)} pts
      </text>
      <text x={width - 86} y="180" fill="#c5d0de" fontSize="14">
        {Math.round(axisEnd)} pts
      </text>
    </svg>
  )
}
