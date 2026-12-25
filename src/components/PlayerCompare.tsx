import { useMemo, useState } from 'react'
import { PLAYERS } from '../data/players'
import { teamLabel } from '../data/teams'
import { pts } from '../lib/format'
import { INJURY_LABELS, injuryFor } from '../lib/injuries'
import {
  COMPARE_MAX_PLAYERS,
  COMPARE_MIN_PLAYERS,
  COMPARE_TRIALS,
  runPlayerCompare,
  type PlayerCompareSuccess,
} from '../lib/playerCompare'
import { positionClass, positionLabel } from '../lib/positions'
import { MATCHUP_RANK_LEGEND } from '../lib/matchup'
import { scoringLabel } from '../lib/scoring'
import type { InjuryRecord, PlayerProjection, ScoringSettings } from '../lib/types'
import { InjuryBadge } from './InjuryBadge'
import { MatchupBadge } from './MatchupBadge'

const EMPTY_SLOTS: Array<string | null> = [null, null]

function filledIds(slots: Array<string | null>): string[] {
  return slots.filter((id): id is string => Boolean(id))
}

function compareKey(
  week: number,
  scoring: ScoringSettings,
  slots: Array<string | null>,
  unavailableIds: Set<string>,
): string {
  return [week, JSON.stringify(scoring), slots.join(','), [...unavailableIds].sort().join(',')].join('|')
}

export function PlayerCompare({
  week,
  scoring,
  projections,
  liveInjuries,
  unavailableIds,
}: {
  week: number
  scoring: ScoringSettings
  projections: Map<string, PlayerProjection>
  liveInjuries: Record<string, InjuryRecord> | null
  unavailableIds: Set<string>
}) {
  const [count, setCount] = useState(2)
  const [slots, setSlots] = useState<Array<string | null>>(EMPTY_SLOTS)
  const [openSlot, setOpenSlot] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<PlayerCompareSuccess | null>(null)
  const [resultKey, setResultKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)

  const selected = filledIds(slots)
  const scoringName = scoringLabel(scoring)
  const currentKey = compareKey(week, scoring, slots, unavailableIds)
  const visibleResult = result && resultKey === currentKey ? result : null
  const visibleError = error && resultKey === currentKey ? error : null
  const visibleElapsed = visibleResult ? elapsedMs : null

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const taken = new Set(selected)
    const rows = PLAYERS.filter((player) => {
      if (taken.has(player.id) && slots[openSlot ?? -1] !== player.id) return false
      if (!needle) return true
      const injury = injuryFor(player.id, liveInjuries)
      return (
        player.name.toLowerCase().includes(needle) ||
        player.team.toLowerCase().includes(needle) ||
        teamLabel(player.team).toLowerCase().includes(needle) ||
        player.pos.toLowerCase().includes(needle) ||
        injury.status.toLowerCase().includes(needle) ||
        INJURY_LABELS[injury.status].toLowerCase().includes(needle)
      )
    })
    rows.sort((a, b) => (projections.get(b.id)?.points ?? 0) - (projections.get(a.id)?.points ?? 0))
    return rows.slice(0, 12)
  }, [query, selected, slots, openSlot, liveInjuries, projections])

  function resize(nextCount: number) {
    const clamped = Math.min(COMPARE_MAX_PLAYERS, Math.max(COMPARE_MIN_PLAYERS, nextCount))
    setCount(clamped)
    setSlots((current) => {
      const next = current.slice(0, clamped)
      while (next.length < clamped) next.push(null)
      return next
    })
    setOpenSlot(null)
    setQuery('')
  }

  function pick(playerId: string) {
    if (openSlot == null) return
    setSlots((current) => current.map((id, index) => (index === openSlot ? playerId : id)))
    setOpenSlot(null)
    setQuery('')
  }

  function clearSlot(index: number) {
    setSlots((current) => current.map((id, slotIndex) => (slotIndex === index ? null : id)))
  }

  function reset() {
    setCount(2)
    setSlots([null, null])
    setOpenSlot(null)
    setQuery('')
    setResult(null)
    setResultKey(null)
    setError(null)
    setElapsedMs(null)
  }

  function run() {
    const started = performance.now()
    const next = runPlayerCompare(slots, projections, COMPARE_TRIALS, 2026 + week, unavailableIds)
    const elapsed = performance.now() - started
    if (!next.ok) {
      setResult(null)
      setResultKey(currentKey)
      setError(next.error)
      setElapsedMs(null)
      return
    }
    setError(null)
    setResult(next)
    setResultKey(currentKey)
    setElapsedMs(elapsed)
  }

  const canRun = slots.every(Boolean) && selected.length >= COMPARE_MIN_PLAYERS
  const leaderAvg = visibleResult?.rows[0]?.avg ?? 0

  return (
    <section className="panel compare-panel" aria-label="Who should I start? Quick compare">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Week {week} · {scoringName} · Start or Sit</p>
          <h2>Who Should I Start? Quick Compare</h2>
          <p>Run a start or sit simulation for 2, 3, or 4 players and rank them most to least projected points.</p>
        </div>
        <button className="ghost" type="button" onClick={reset}>Clear</button>
      </div>

      <div className="compare-toolbar">
        <div className="seg compact" role="group" aria-label="Players to compare">
          {[2, 3, 4].map((value) => (
            <button
              key={value}
              type="button"
              className={count === value ? 'on' : ''}
              onClick={() => resize(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <small>Week {week} · {scoringName} · {COMPARE_TRIALS.toLocaleString()} sims</small>
      </div>
      <p className="compare-legend">{MATCHUP_RANK_LEGEND}</p>

      <div className="compare-slots">
        {slots.map((id, index) => {
          const proj = id ? projections.get(id) : null
          const injury = id ? injuryFor(id, liveInjuries) : null
          return (
            <div key={`slot-${index}`} className="compare-slot">
              <button
                type="button"
                className={`compare-pick ${openSlot === index ? 'open' : ''}`}
                onClick={() => {
                  setOpenSlot(index)
                  setQuery('')
                }}
              >
                {proj && injury ? (
                  <>
                    <span className={`pos-pill pos-${positionClass(proj.player.pos)}`}>{positionLabel(proj.player.pos)}</span>
                    <span className="compare-pick-copy">
                      <b>
                        <span className="player-name">{proj.player.name}</span>
                        <InjuryBadge record={injury} compact />
                      </b>
                      <small>
                        {proj.player.team} · {positionLabel(proj.player.pos)} · {proj.bye ? 'BYE' : `${pts(proj.points)} proj`}
                      </small>
                      <MatchupBadge proj={proj} />
                    </span>
                  </>
                ) : (
                  <span className="slot-empty">Pick player {index + 1}</span>
                )}
              </button>
              {id ? (
                <button className="ghost compare-clear-slot" type="button" onClick={() => clearSlot(index)} aria-label={`Remove player ${index + 1}`}>
                  ×
                </button>
              ) : null}
            </div>
          )
        })}
      </div>

      {openSlot != null && (
        <div className="compare-search">
          <input
            className="search"
            value={query}
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, team, position, or injury"
            aria-label={`Search player ${openSlot + 1}`}
          />
          <div className="compare-options" role="listbox" aria-label="Matching players">
            {matches.map((player) => {
              const proj = projections.get(player.id)
              const injury = injuryFor(player.id, liveInjuries)
              return (
                <button
                  key={player.id}
                  type="button"
                  className="compare-option"
                  onClick={() => pick(player.id)}
                >
                  <span className={`pos-pill pos-${positionClass(player.pos)}`}>{positionLabel(player.pos)}</span>
                  <span className="who">
                    <b>
                      <span className="player-name">{player.name}</span>
                      <InjuryBadge record={injury} compact />
                    </b>
                    <small>{player.team} · {positionLabel(player.pos)}</small>
                    {proj ? <MatchupBadge proj={proj} /> : null}
                  </span>
                  <span className="nums">
                    <strong>{proj?.bye ? 'BYE' : pts(proj?.points ?? 0)}</strong>
                    <small>proj</small>
                  </span>
                </button>
              )
            })}
            {matches.length === 0 ? <p className="lede">No matching players.</p> : null}
          </div>
        </div>
      )}

      <div className="compare-actions">
        <button className="primary" type="button" onClick={run} disabled={!canRun}>
          Run start/sit simulation
        </button>
        {!canRun ? <small>Pick {count} different players to rank them.</small> : null}
      </div>

      {visibleError ? <p className="form-error">{visibleError}</p> : null}
      {result && !visibleResult ? <p className="lede">Players, week, or scoring changed. Run the simulation again.</p> : null}

      {visibleResult && (
        <div className="compare-results">
          <p className="compare-metric-label">Ranked by average points across {visibleResult.trials.toLocaleString()} simulations</p>
          {visibleResult.rows.map((row) => {
            const proj = projections.get(row.playerId)
            if (!proj) return null
            const injury = injuryFor(row.playerId, liveInjuries)
            const width = leaderAvg > 0 ? Math.max(8, (row.avg / leaderAvg) * 100) : 8
            return (
              <article key={row.playerId} className={`compare-row rank-${row.rank}`}>
                <span className="compare-rank">#{row.rank}</span>
                <div className="compare-row-main">
                  <div className="compare-row-head">
                    <span className={`pos-pill pos-${positionClass(proj.player.pos)}`}>{positionLabel(proj.player.pos)}</span>
                    <b>
                      <span className="player-name">{proj.player.name}</span>
                      <InjuryBadge record={injury} compact />
                    </b>
                    <small>{proj.player.team} · {positionLabel(proj.player.pos)}</small>
                    <MatchupBadge proj={proj} />
                  </div>
                  <div className="compare-bar" aria-hidden="true">
                    <i style={{ width: `${width}%` }} />
                  </div>
                  <div className="compare-stats">
                    <span><em>Avg pts</em><strong>{pts(row.avg)}</strong></span>
                    <span><em>Median</em><strong>{pts(row.median)}</strong></span>
                    <span><em>Floor 15%</em><strong>{pts(row.floor)}</strong></span>
                    <span><em>Ceiling 85%</em><strong>{pts(row.ceiling)}</strong></span>
                    <span><em>#1 Finish</em><strong>{(row.firstPlaceRate * 100).toFixed(1)}%</strong></span>
                  </div>
                </div>
              </article>
            )
          })}
          <p className="lede compare-note">
            Projections vary from week to week. Use this ranking as a guide, then trust your gut.
            {visibleElapsed != null ? ` Ranked in ${Math.max(1, Math.round(visibleElapsed))} ms.` : ''}
          </p>
        </div>
      )}
    </section>
  )
}
