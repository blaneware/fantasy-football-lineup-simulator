import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { PLAYERS } from '../data/players'
import { teamLabel } from '../data/teams'
import { compareShareText, compareShareUrl, emailShareUrl, facebookShareUrl, smsShareUrl } from '../lib/compareShare'
import { pts } from '../lib/format'
import { INJURY_LABELS, injuryFor } from '../lib/injuries'
import { MATCHUP_RANK_LEGEND, matchupLabel } from '../lib/matchup'
import {
  COMPARE_MAX_PLAYERS,
  COMPARE_MIN_PLAYERS,
  COMPARE_TRIALS,
  compareVerdict,
  highestProjectedIds,
  runPlayerCompare,
  simLeaderOutsideProjectionLead,
  sortCompareRows,
  topProjectionBadgeLabel,
  type CompareSortKey,
  type PlayerCompareSuccess,
} from '../lib/playerCompare'
import { positionClass, positionLabel } from '../lib/positions'
import { scoringLabel } from '../lib/scoring'
import { downloadCanvas, drawCompareShareCard, xIntentUrl } from '../lib/shareCard'
import { compareStatPills } from '../lib/statLine'
import { teamAccent } from '../lib/teamAccent'
import type { InjuryRecord, PlayerProjection, ScoringSettings } from '../lib/types'
import { InjuryBadge } from './InjuryBadge'
import { MatchupBadge } from './MatchupBadge'
import { PlayerAvatar } from './PlayerAvatar'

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

function TopProjectionBadge({ tied }: { tied: boolean }) {
  return (
    <span className={`top-proj-badge ${tied ? 'tied' : ''}`}>
      {topProjectionBadgeLabel(tied)}
    </span>
  )
}

function CompareRangeBar({
  floor,
  median,
  ceiling,
  scaleMax,
}: {
  floor: number
  median: number
  ceiling: number
  scaleMax: number
}) {
  const max = Math.max(scaleMax, 1)
  return (
    <span className="range compare-range" aria-label={`Floor ${pts(floor)}, median ${pts(median)}, ceiling ${pts(ceiling)}`}>
      <i style={{ left: `${(floor / max) * 100}%`, width: `${Math.max(4, ((ceiling - floor) / max) * 100)}%` }} />
      <b style={{ left: `${(median / max) * 100}%` }} />
    </span>
  )
}

export function PlayerCompare({
  week,
  scoring,
  projections,
  liveInjuries,
  unavailableIds,
  presetIds = null,
  catalogRevision = 0,
}: {
  week: number
  scoring: ScoringSettings
  projections: Map<string, PlayerProjection>
  liveInjuries: Record<string, InjuryRecord> | null
  unavailableIds: Set<string>
  presetIds?: string[] | null
  catalogRevision?: number
}) {
  const [count, setCount] = useState(2)
  const [slots, setSlots] = useState<Array<string | null>>(EMPTY_SLOTS)
  const [openSlot, setOpenSlot] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<PlayerCompareSuccess | null>(null)
  const [resultKey, setResultKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)
  const [sortKey, setSortKey] = useState<CompareSortKey>('avg')
  const [shareOpen, setShareOpen] = useState(false)
  const [shareNote, setShareNote] = useState<string | null>(null)
  const [canNativeShare, setCanNativeShare] = useState(false)
  const [canCopyImage, setCanCopyImage] = useState(false)
  const shareCanvasRef = useRef<HTMLCanvasElement>(null)
  const sharePreviewRef = useRef<HTMLImageElement>(null)
  const shareBodyRef = useRef<HTMLDivElement>(null)
  const drawShareRef = useRef<() => void | Promise<void>>(() => {})
  const appliedPresetRef = useRef<string>('')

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
      if (!needle && unavailableIds.has(player.id)) return false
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
    void catalogRevision
    return rows.slice(0, 12)
  }, [query, selected, slots, openSlot, liveInjuries, projections, catalogRevision, unavailableIds])

  const names = useMemo(() => {
    const map: Record<string, string> = {}
    for (const id of selected) {
      const proj = projections.get(id)
      if (proj) map[id] = proj.player.name
    }
    return map
  }, [selected, projections])

  const rankedRows = visibleResult ? sortCompareRows(visibleResult.rows, sortKey) : []
  const verdict = visibleResult ? compareVerdict(visibleResult.rows, names) : null
  const scaleMax = rankedRows.reduce((max, row) => Math.max(max, row.ceiling), 1)
  const projectionLeaderIds = useMemo(
    () => highestProjectedIds(selected, projections),
    [selected, projections],
  )
  const projectionLeaders = useMemo(() => new Set(projectionLeaderIds), [projectionLeaderIds])
  const projectionTied = projectionLeaderIds.length > 1
  const simDiffersFromProjection = Boolean(
    visibleResult && simLeaderOutsideProjectionLead(projectionLeaderIds, visibleResult.rows),
  )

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
    setSortKey('avg')
    setShareOpen(false)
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
    setSortKey('avg')
  }

  function sharePlayers() {
    return rankedRows.flatMap((row) => {
      const proj = projections.get(row.playerId)
      if (!proj) return []
      return [{
        rank: row.rank,
        playerId: proj.player.id,
        name: proj.player.name,
        pos: positionLabel(proj.player.pos),
        team: proj.player.team,
        playerPos: proj.player.pos,
        matchup: matchupLabel(proj),
        avg: row.avg,
        floor: row.floor,
        ceiling: row.ceiling,
        firstPlaceRate: row.firstPlaceRate,
      }]
    })
  }

  function shareInput() {
    return {
      week,
      scoring: scoringName,
      verdict,
      players: sharePlayers(),
      matchupUrl: compareShareUrl(week, scoring.preset, scoring.tePremium),
    }
  }

  async function drawShare() {
    if (!shareCanvasRef.current || !verdict) return
    await drawCompareShareCard(shareCanvasRef.current, {
      week,
      scoring: scoringName,
      verdictLabel: verdict.label,
      verdictSubtitle: verdict.subtitle,
      players: sharePlayers(),
    })
    if (sharePreviewRef.current && shareCanvasRef.current) {
      sharePreviewRef.current.src = shareCanvasRef.current.toDataURL('image/png')
    }
  }

  function openShare() {
    setShareOpen(true)
    setShareNote(null)
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
    setCanCopyImage(typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function')
  }

  useLayoutEffect(() => {
    drawShareRef.current = drawShare
  })

  useEffect(() => {
    if (!shareOpen) return
    const frame = window.requestAnimationFrame(() => {
      void drawShareRef.current()
      if (shareBodyRef.current) shareBodyRef.current.scrollTop = 0
    })
    return () => window.cancelAnimationFrame(frame)
  }, [shareOpen, resultKey, week, scoringName])

  function shareTitle() {
    return `Who should I start? Week ${week} ${scoringName}`
  }

  async function pngFile(): Promise<File | null> {
    const canvas = shareCanvasRef.current
    if (!canvas) return null
    await drawShare()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) return null
    return new File([blob], `start-sit-week-${week}.png`, { type: 'image/png' })
  }

  async function nativeShare() {
    const text = compareShareText(shareInput())
    const url = shareInput().matchupUrl ?? compareShareUrl(week, scoring.preset, scoring.tePremium)
    try {
      const file = await pngFile()
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: shareTitle(), text, url })
      } else {
        await navigator.share({ title: shareTitle(), text, url })
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setShareNote('Share cancelled or unavailable')
    }
  }

  async function instagramShare() {
    const text = compareShareText(shareInput())
    try {
      const file = await pngFile()
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: shareTitle(), text })
        return
      }
      if (shareCanvasRef.current) {
        downloadCanvas(shareCanvasRef.current, `start-sit-week-${week}.png`)
      }
      await navigator.clipboard.writeText(text)
      setShareNote('Image saved & caption copied — open Instagram to post or share to your Story.')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setShareNote('Could not prepare the Instagram share')
    }
  }

  async function saveImage() {
    try {
      const file = await pngFile()
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: shareTitle(), text: compareShareText(shareInput()) })
        setShareNote('Tip: on iPhone, tap Save Image from the share sheet or hold the preview to add to Photos.')
        return
      }
      if (shareCanvasRef.current) {
        downloadCanvas(shareCanvasRef.current, `start-sit-week-${week}.png`)
        setShareNote('Tip: on iPhone, tap Save Image from the share sheet or hold the preview to add to Photos.')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setShareNote('Could not save the image')
    }
  }

  async function copyImage() {
    try {
      const canvas = shareCanvasRef.current
      if (!canvas) return
      await drawShare()
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('PNG failed')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setShareNote('Copied image!')
    } catch {
      setShareNote('Copy image failed')
    }
  }

  async function copyShare() {
    try {
      await navigator.clipboard.writeText(compareShareText(shareInput()))
      setShareNote('Start/sit post copied')
    } catch {
      setShareNote('Copy failed')
    }
  }

  useEffect(() => {
    if (!presetIds || presetIds.length === 0) return
    const key = presetIds.join(',')
    if (appliedPresetRef.current === key) return
    appliedPresetRef.current = key
    const ids = presetIds.slice(0, COMPARE_MAX_PLAYERS)
    const nextCount = Math.min(COMPARE_MAX_PLAYERS, Math.max(COMPARE_MIN_PLAYERS, ids.length))
    const nextSlots: Array<string | null> = ids.slice(0, nextCount)
    while (nextSlots.length < nextCount) nextSlots.push(null)
    setCount(nextCount)
    setSlots(nextSlots)
    setOpenSlot(null)
    setQuery('')
    setResult(null)
    setResultKey(null)
    setError(null)
    setElapsedMs(null)
    setShareOpen(false)
  }, [presetIds])

  const canRun = slots.every(Boolean) && selected.length >= COMPARE_MIN_PLAYERS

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
          const isTopProjection = Boolean(id && projectionLeaders.has(id))
          return (
            <div key={`slot-${index}`} className="compare-slot">
              <button
                type="button"
                className={`compare-pick team-accent${openSlot === index ? ' open' : ''}${isTopProjection ? ' top-proj' : ''}`}
                style={proj ? ({ ['--team-accent']: teamAccent(proj.player.team) } as CSSProperties) : undefined}
                onClick={() => {
                  setOpenSlot(index)
                  setQuery('')
                }}
              >
                {proj && injury ? (
                  <span className="compare-pick-main">
                    <PlayerAvatar player={proj.player} size="hero" eager />
                    <span className={`pos-pill pos-${positionClass(proj.player.pos)}`}>{positionLabel(proj.player.pos)}</span>
                    <span className="compare-pick-copy">
                      <b>
                        <span className="player-name">{proj.player.name}</span>
                        <InjuryBadge record={injury} compact />
                      </b>
                      <small>
                        {proj.player.team} · {positionLabel(proj.player.pos)} · {proj.bye ? 'BYE' : `${pts(proj.points)} proj`}
                      </small>
                      {isTopProjection ? <TopProjectionBadge tied={projectionTied} /> : null}
                      <MatchupBadge proj={proj} />
                    </span>
                  </span>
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
                  <span className="compare-option-main">
                  <PlayerAvatar player={player} size="compact" />
                  <span className={`pos-pill pos-${positionClass(player.pos)}`}>{positionLabel(player.pos)}</span>
                  <span className="who">
                    <b>
                      <span className="player-name">{player.name}</span>
                      <InjuryBadge record={injury} compact />
                    </b>
                    <small>{player.team} · {positionLabel(player.pos)}</small>
                    {proj ? <MatchupBadge proj={proj} /> : null}
                  </span>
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
        {visibleResult ? (
          <button className="ghost" type="button" onClick={openShare}>Share Start/Sit</button>
        ) : null}
        {!canRun ? <small>Pick {count} different players to rank them.</small> : null}
      </div>

      {visibleError ? <p className="form-error">{visibleError}</p> : null}
      {result && !visibleResult ? <p className="lede">Players, week, or scoring changed. Run the simulation again.</p> : null}

      {visibleResult && verdict && (
        <div className="compare-results">
          <div className="compare-verdict">
            <span className={`verdict-badge ${verdict.tone}`}>{verdict.label}</span>
            <p>{verdict.subtitle}</p>
          </div>
          {simDiffersFromProjection ? (
            <p className="compare-proj-note">
              Orange highlight marks the highest weekly projection. The Start/Lean result follows the {visibleResult.trials.toLocaleString()}-sim ranking.
            </p>
          ) : null}
          <div className="seg compact compare-sort" role="group" aria-label="Rank strategy">
            {([
              ['avg', 'Avg pts'],
              ['floor', 'Safe Floor'],
              ['ceiling', 'Chase Upside'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={sortKey === key ? 'on' : ''}
                onClick={() => setSortKey(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="compare-metric-label">
            Ranked by {sortKey === 'floor' ? 'Floor 15%' : sortKey === 'ceiling' ? 'Ceiling 85%' : 'average points'} across {visibleResult.trials.toLocaleString()} simulations
          </p>
          {rankedRows.map((row) => {
            const proj = projections.get(row.playerId)
            if (!proj) return null
            const injury = injuryFor(row.playerId, liveInjuries)
            const isTopProjection = projectionLeaders.has(row.playerId)
            return (
              <article
                key={row.playerId}
                className={`compare-row team-accent rank-${row.rank}${isTopProjection ? ' top-proj' : ''}`}
                style={{ ['--team-accent']: teamAccent(proj.player.team) } as CSSProperties}
              >
                <span className="compare-rank">#{row.rank}</span>
                <div className="compare-row-main">
                  <div className="compare-row-head">
                    <PlayerAvatar player={proj.player} size="hero" eager />
                    <span className={`pos-pill pos-${positionClass(proj.player.pos)}`}>{positionLabel(proj.player.pos)}</span>
                    <b>
                      <span className="player-name">{proj.player.name}</span>
                      <InjuryBadge record={injury} compact />
                    </b>
                    <small>
                      {proj.player.team} · {positionLabel(proj.player.pos)}
                      {proj.bye ? ' · BYE' : ` · ${pts(proj.points)} proj`}
                    </small>
                    {isTopProjection ? <TopProjectionBadge tied={projectionTied} /> : null}
                    <MatchupBadge proj={proj} />
                  </div>
                  <CompareRangeBar floor={row.floor} median={row.median} ceiling={row.ceiling} scaleMax={scaleMax} />
                  <div className="compare-statline">
                    {compareStatPills(proj).map((pill) => (
                      <span key={pill}>{pill}</span>
                    ))}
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
            Projections vary from week to week. Trust your gut and good luck 🤘
            {visibleElapsed != null ? ` Ranked in ${Math.max(1, Math.round(visibleElapsed))} ms.` : ''}
          </p>
        </div>
      )}

      {shareOpen && visibleResult && verdict ? (
        <div className="modal-backdrop" onClick={() => setShareOpen(false)} role="presentation">
          <div className="modal share-modal" role="dialog" aria-modal="true" aria-labelledby="compare-share-title" onClick={(event) => event.stopPropagation()}>
            <div className="panel-head">
              <div>
                <h2 id="compare-share-title">Share Start/Sit</h2>
                <p>Share the card or caption. Nothing is posted automatically.</p>
              </div>
              <button className="ghost" type="button" onClick={() => setShareOpen(false)}>Close</button>
            </div>
            <div className="share-modal-body" ref={shareBodyRef}>
            <canvas ref={shareCanvasRef} className="share-canvas-source" aria-hidden="true" />
            <img ref={sharePreviewRef} className="share-preview" alt="Start/sit share card preview" />
            <div className="share-actions">
              {canNativeShare ? (
                <button className="primary" type="button" onClick={() => void nativeShare()}>More / Share…</button>
              ) : null}
              <button className="ghost" type="button" onClick={() => void saveImage()}>Save to Photos / Download PNG</button>
              {canCopyImage ? (
                <button className="ghost" type="button" onClick={() => void copyImage()}>Copy Image</button>
              ) : null}
              <button className="ghost" type="button" onClick={() => void copyShare()}>Copy text/link</button>
              <a className="primary link-btn" href={xIntentUrl(compareShareText(shareInput()))} target="_blank" rel="noopener noreferrer">
                Share to X
              </a>
              <a className="ghost link-btn" href={smsShareUrl(compareShareText(shareInput()))}>
                Text Message
              </a>
              <a
                className="ghost link-btn"
                href={facebookShareUrl(shareInput().matchupUrl ?? compareShareUrl(week, scoring.preset, scoring.tePremium), compareShareText(shareInput()))}
                target="_blank"
                rel="noopener noreferrer"
              >
                Facebook
              </a>
              <button className="ghost" type="button" onClick={() => void instagramShare()}>Instagram</button>
              <a
                className="ghost link-btn"
                href={emailShareUrl(shareTitle(), compareShareText(shareInput()))}
              >
                Email
              </a>
            </div>
            {shareNote ? <p className="lede">{shareNote}</p> : null}
            <p className="share-copy">{compareShareText(shareInput())}</p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
