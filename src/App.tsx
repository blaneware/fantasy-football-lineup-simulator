import { useEffect, useMemo, useRef, useState } from 'react'
import { TEAMS, teamLabel } from './data/teams'
import { PLAYER_COUNT, PLAYERS, SKILL_COUNT, playerById } from './data/players'
import { teamsOnBye } from './data/schedule'
import { pts, pct, signed } from './lib/format'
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
import { loadState, saveState, shareUrl } from './lib/persist'
import { autoFillLineup, projectPool, summarizeLineup } from './lib/projections'
import { presetSettings, scoringLabel } from './lib/scoring'
import { runHeadToHead } from './lib/simulation'
import type {
  AppState,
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

function matchupText(proj: PlayerProjection): string {
  if (proj.bye) return 'BYE'
  const side = proj.home ? 'vs' : '@'
  const pos = proj.player.pos === 'DST' ? 'D/ST' : proj.player.pos
  return `${side} ${proj.opponent} · #${proj.oppRank} vs ${pos}`
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState())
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
  const weekStripRef = useRef<HTMLDivElement>(null)

  const projections = useMemo(() => projectPool(state.week, state.scoring), [state.week, state.scoring])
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

  useEffect(() => {
    saveState(state)
  }, [state])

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

  const filteredPlayers = useMemo(() => {
    const selected = selectedSlot ? slots.find((slot) => slot.id === selectedSlot) : null
    const needle = query.trim().toLowerCase()
    const rows = PLAYERS.filter((player) => {
      if (selected && !slotEligible(selected.type, player.pos)) return false
      if (posFilter === 'FLEX' && !['RB', 'WR', 'TE'].includes(player.pos)) return false
      if (posFilter !== 'ALL' && posFilter !== 'FLEX' && player.pos !== posFilter) return false
      if (!needle) return true
      return (
        player.name.toLowerCase().includes(needle) ||
        player.team.toLowerCase().includes(needle) ||
        teamLabel(player.team).toLowerCase().includes(needle)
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
  }, [query, posFilter, sortKey, projections, selectedSlot, slots])

  const byeTeams = teamsOnBye(state.week)
  const preset = detectPreset(state.slots)

  async function copyText(text: string, ok: string) {
    try {
      await navigator.clipboard.writeText(text)
      setToast(ok)
    } catch {
      setToast('Copy failed')
    }
  }

  function lineupShareText(): string {
    const lines = [
      `Fantasy Football Lineup Simulator · 2026 Week ${state.week} · ${scoringLabel(state.scoring)}`,
      rosterSummary(state.slots),
    ]
    for (const slot of slots) {
      const id = state.lineup[slot.id]
      const proj = id ? projections.get(id) : null
      if (!proj) {
        lines.push(`${slot.label}: —`)
        continue
      }
      const flag = proj.bye ? 'BYE' : `${pts(proj.points)} pts`
      lines.push(`${slot.label}: ${proj.player.name} (${proj.player.team}) ${flag}`)
    }
    lines.push(`Proj ${pts(summary.projected)} · Floor ${pts(summary.floor)} · Ceil ${pts(summary.ceiling)}`)
    lines.push(shareUrl(state))
    return lines.join('\n')
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">FF</span>
          <div className="brand-copy">
            <strong>
              <span>Fantasy Football</span>
              <span>Lineup Simulator</span>
            </strong>
            <em>2026 weekly projector</em>
          </div>
        </div>
        <div className="week-strip" role="tablist" aria-label="NFL week" ref={weekStripRef}>
          {Array.from({ length: 18 }, (_, index) => index + 1).map((week) => (
            <button
              key={week}
              className={week === state.week ? 'week active' : 'week'}
              onClick={() => update({ week })}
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
          <button className="ghost" onClick={() => setScoringOpen((open) => !open)}>
            Custom scoring
          </button>
        </div>
      </header>

      {scoringOpen && (
        <ScoringPanel
          scoring={state.scoring}
          onChange={(scoring) => update({ scoring })}
        />
      )}

      <section className="hero">
        <div>
          <p className="eyebrow">Week {state.week} · {scoringLabel(state.scoring)}</p>
          <h1>Build any lineup. See the week before it happens.</h1>
          <p className="lede">
            {PLAYER_COUNT} real 2026 players, official byes, and defense-vs-position ranks.
            {byeTeams.length > 0 ? ` On bye: ${byeTeams.join(', ')}.` : ' Every team plays this week.'}
          </p>
        </div>
        <div className="hero-metrics">
          <Metric label="Projected" value={pts(summary.projected)} accent />
          <Metric label="Floor 15%" value={pts(summary.floor)} />
          <Metric label="Median" value={pts(summary.median)} />
          <Metric label="Ceiling 85%" value={pts(summary.ceiling)} />
        </div>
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
              <p>{rosterSummary(state.slots)}</p>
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
                const filled = autoFillLineup(state.slots, projections, board === 'opp' ? new Set(youIds) : new Set())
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
              const team = proj ? TEAMS[proj.player.team] : null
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
                  <span className="slot-tag">{slot.label}</span>
                  {proj ? (
                    <>
                      <span className="slot-player">
                        <i style={{ background: team?.color }} />
                        <span>
                          <b>{proj.player.name}</b>
                          <small>{proj.player.team} · {proj.player.pos === 'DST' ? 'D/ST' : proj.player.pos}</small>
                        </span>
                      </span>
                      <span className="slot-meta">
                        {proj.bye ? (
                          <em className="badge tough">BYE · swap</em>
                        ) : (
                          <em className={`badge ${proj.grade?.toLowerCase()}`}>{proj.grade} · {matchupText(proj)}</em>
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
            <button className="primary" onClick={() => copyText(lineupShareText(), 'Lineup copied for X')}>
              Copy lineup for X
            </button>
            <button className="ghost" onClick={() => copyText(shareUrl(state), 'Share link copied')}>
              Copy share link
            </button>
          </div>
        </section>

        <section className={`panel pool-panel ${mobileTab === 'players' ? 'show' : ''}`}>
          <div className="panel-head">
            <div>
              <h2>Player pool</h2>
              <p>{filteredPlayers.length} shown · {SKILL_COUNT} skill players</p>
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
                className={posFilter === filter ? 'on' : ''}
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
              const team = TEAMS[player.team]
              return (
                <button key={player.id} className="player-row" onClick={() => assignPlayer(player.id)}>
                  <i style={{ background: team.color }} />
                  <span className="who">
                    <b>{player.name}</b>
                    <small>{player.team} · {player.pos === 'DST' ? 'D/ST' : player.pos}</small>
                  </span>
                  <span className="match">
                    {proj.bye ? <em className="badge tough">BYE</em> : <em className={`badge ${proj.grade?.toLowerCase()}`}>{matchupText(proj)}</em>}
                  </span>
                  <span className="nums">
                    <strong>{pts(proj.points)}</strong>
                    <small>ceil {pts(proj.ceiling)}</small>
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
            <h2>Weekly outlook</h2>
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
                  <span>{slot.label}</span>
                  <b>{proj.player.name}</b>
                  <RangeBar floor={proj.floor} median={proj.median} ceiling={proj.ceiling} />
                  <strong>{pts(proj.points)}</strong>
                </button>
                {open && (
                  <div className="stat-grid">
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
            <p>10,000 client-side trials · same week, same roster slots</p>
          </div>
          <button
            className="primary"
            onClick={() => {
              if (oppIds.length === 0) {
                setLineup(autoFillLineup(state.slots, projections, new Set(youIds)), 'opp')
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
            {sim ? (
              <>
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
              setLineup(autoFillLineup(state.slots, projections, new Set(youIds)), 'opp')
            }}
          >
            Auto-generate opponent
          </button>
          <button className="ghost" onClick={() => setLineup(emptyLineup(state.slots), 'opp')}>Clear opponent</button>
        </div>
      </section>

      <footer>
        2026 season projection & simulation model. Built-in schedule, player pool, and defense ranks — no external API.
        Slot counts, scoring, week, and both lineups persist in the URL and local storage.
      </footer>
      {toast && <div className="toast">{toast}</div>}
    </div>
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
            <rect x={x} y={150 - oh} width={barW} height={oh} rx="3" fill="#22d3ee" opacity="0.45" />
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
