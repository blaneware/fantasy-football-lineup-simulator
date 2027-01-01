import { useMemo, useState, type CSSProperties } from 'react'
import { teamLabel } from '../data/teams'
import { pts } from '../lib/format'
import { injuryFor, isUnavailable } from '../lib/injuries'
import { isPracticeSquad } from '../lib/playerCatalog'
import { projectionFeedStatus } from '../lib/liveProjections'
import {
  COMPARE_FROM_RANKINGS_MAX,
  buildRankRows,
  projectionFromRankRow,
  rosHorizonLabel,
  rosMatchupLabel,
  rosToggleLabel,
  type RankHorizon,
  type RankRow,
  type RankSortDir,
  type RankSortKey,
} from '../lib/rankings'
import { positionClass, positionLabel } from '../lib/positions'
import { scoringLabel } from '../lib/scoring'
import { compareStatPills } from '../lib/statLine'
import { teamAccent } from '../lib/teamAccent'
import type { InjuryRecord, PosFilter, ScoringSettings } from '../lib/types'
import { InjuryBadge } from './InjuryBadge'
import { MatchupBadge } from './MatchupBadge'
import { PlayerAvatar } from './PlayerAvatar'

const POS_FILTERS: PosFilter[] = ['ALL', 'QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DST']

const SORT_COLUMNS: { key: RankSortKey; label: string }[] = [
  { key: 'rank', label: 'Rank' },
  { key: 'proj', label: 'Proj/Avg' },
  { key: 'floor', label: 'Floor 15%' },
  { key: 'ceiling', label: 'Ceiling 85%' },
  { key: 'median', label: 'Median' },
]

function RankMatchup({ row, horizon }: { row: RankRow; horizon: RankHorizon }) {
  if (horizon === 'week') return <MatchupBadge proj={row.weekly} />
  return (
    <span className="ros-slate" title={rosMatchupLabel(row.remaining)}>
      <em className={`badge ${row.bye ? 'tough' : 'neutral'}`}>
        {row.gamesLeft} game{row.gamesLeft === 1 ? '' : 's'} left
      </em>
      {row.remaining.map((slot) => (
        <em key={slot.week} className={`badge ${slot.bye ? 'tough' : 'neutral'}`}>
          {slot.bye || !slot.opponent ? `W${slot.week} BYE` : `W${slot.week} ${slot.home ? 'vs' : '@'} ${slot.opponent}`}
        </em>
      ))}
    </span>
  )
}

export function Rankings({
  week,
  scoring,
  liveInjuries,
  compareIds,
  onToggleCompare,
  scheduleRevision = 0,
  catalogRevision = 0,
  projectionRevision = 0,
}: {
  week: number
  scoring: ScoringSettings
  liveInjuries: Record<string, InjuryRecord> | null
  compareIds: string[]
  onToggleCompare: (playerId: string) => void
  scheduleRevision?: number
  catalogRevision?: number
  projectionRevision?: number
}) {
  const [horizon, setHorizon] = useState<RankHorizon>('week')
  const [filter, setFilter] = useState<PosFilter>('ALL')
  const [query, setQuery] = useState('')
  const [hideOutIr, setHideOutIr] = useState(true)
  const [sortKey, setSortKey] = useState<RankSortKey>('proj')
  const [sortDir, setSortDir] = useState<RankSortDir>('desc')

  const rows = useMemo(
    () =>
      {
        void scheduleRevision
        void catalogRevision
        void projectionRevision
        return buildRankRows({
          week,
          scoring,
          horizon,
          filter,
          query,
          hideOutIr,
          sortKey,
          sortDir,
          injuryStatus: (playerId) => injuryFor(playerId, liveInjuries).status,
          teamName: teamLabel,
        })
      },
    [week, scoring, horizon, filter, query, hideOutIr, sortKey, sortDir, liveInjuries, scheduleRevision, catalogRevision, projectionRevision],
  )

  const scoringName = scoringLabel(scoring)
  const horizonCopy =
    horizon === 'ros' ? rosHorizonLabel(week) : `Week ${week} projections`
  const compareFull = compareIds.length >= COMPARE_FROM_RANKINGS_MAX

  function toggleSort(nextKey: RankSortKey) {
    if (sortKey === nextKey) {
      setSortDir((current) => (current === 'desc' ? 'asc' : 'desc'))
      return
    }
    setSortKey(nextKey)
    setSortDir(nextKey === 'rank' ? 'asc' : 'desc')
  }

  return (
    <section className={`panel rankings-panel ${compareIds.length > 0 ? 'has-compare-bar' : ''}`} id="rankings" aria-label="Rankings, Projections and Stats">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Week {week} · {scoringName} · Rankings</p>
          <h2>Rankings, Projections & Stats</h2>
          <p>
            {horizonCopy}. Scoring follows the app ({scoringName}). Tiers split on live projection drop-offs in this filter.
            {' '}
            {(() => {
              const feed = projectionFeedStatus(week)
              const when = feed.updatedAt ? new Date(feed.updatedAt).toLocaleString() : null
              return `${feed.label}${when ? ` · updated ${when}` : ''}.`
            })()}
          </p>
        </div>
      </div>

      <div className="rankings-toolbar">
        <div className="seg compact" role="group" aria-label="Weekly or rest of season">
          <button
            type="button"
            className={horizon === 'week' ? 'on' : ''}
            onClick={() => setHorizon('week')}
          >
            Week {week}
          </button>
          <button
            type="button"
            className={horizon === 'ros' ? 'on' : ''}
            onClick={() => setHorizon('ros')}
          >
            {rosToggleLabel(week)}
          </button>
        </div>
        <button
          type="button"
          className={hideOutIr ? 'ghost on-toggle hide-out-pill' : 'ghost hide-out-pill'}
          aria-pressed={hideOutIr}
          onClick={() => setHideOutIr((current) => !current)}
        >
          Hide OUT / IR
        </button>
      </div>

      {horizon === 'ros' ? (
        <p className="rankings-note">{rosHorizonLabel(week)}. Bye weeks add 0.0. This is not an external ROS feed.</p>
      ) : null}

      <input
        className="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search player or team"
        aria-label="Search rankings by player or team"
      />

      <div className="filters rankings-filters">
        {POS_FILTERS.map((pos) => (
          <button
            key={pos}
            type="button"
            className={`${filter === pos ? 'on' : ''} ${pos !== 'ALL' ? `pos-${positionClass(pos)}` : ''}`.trim()}
            onClick={() => setFilter(pos)}
          >
            {pos === 'DST' ? 'D/ST' : pos}
          </button>
        ))}
      </div>

      <p className="rankings-note">
        {rows.length} players shown. D/ST FF, SAF, and yds agn are simulator-modeled estimates from sacks, recoveries, and points allowed.
      </p>

      <div className="rankings-sortbar" role="group" aria-label="Sort rankings">
        {SORT_COLUMNS.map((column) => (
          <button
            key={column.key}
            type="button"
            className={sortKey === column.key ? 'on' : ''}
            onClick={() => toggleSort(column.key)}
          >
            {column.label}
            {sortKey === column.key ? (sortDir === 'desc' ? ' ↓' : ' ↑') : ''}
          </button>
        ))}
      </div>

      <div className="rankings-table" role="table" aria-label={`${horizonCopy} rankings`}>
        <div className="rankings-head" role="row">
          <button
            type="button"
            className={`rankings-head-btn ${sortKey === 'rank' ? 'on' : ''}`}
            onClick={() => toggleSort('rank')}
          >
            Rank
          </button>
          <span>Player</span>
          <span>Matchup</span>
          <span>Stats</span>
          <div className="rankings-head-metrics">
            {([
              ['proj', 'Avg'],
              ['floor', 'Floor'],
              ['median', 'Med'],
              ['ceiling', 'Ceil'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`rankings-head-btn ${sortKey === key ? 'on' : ''}`}
                onClick={() => toggleSort(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <span>Compare</span>
        </div>

        {rows.map((row, index) => {
          const injury = injuryFor(row.player.id, liveInjuries)
          const proj = projectionFromRankRow(row, week)
          const added = compareIds.includes(row.player.id)
          const showTier = index === 0 || rows[index - 1]?.tier !== row.tier
          return (
            <div key={row.player.id} className="rankings-block">
              {showTier ? (
                <div className="rank-tier" role="separator">
                  Tier {row.tier}
                </div>
              ) : null}
              <article
                className={`rank-row ${added ? 'is-added' : ''}`}
                style={{ ['--team-accent']: teamAccent(row.player.team) } as CSSProperties}
              >
                <span className="rank-num">#{row.rank}</span>
                <div className="rank-player">
                  <PlayerAvatar player={row.player} size="compact" />
                  <span className={`pos-pill pos-${positionClass(row.player.pos)}`}>{positionLabel(row.player.pos)}</span>
                  <span className="who">
                    <b>
                      <span className="player-name">{row.player.name}</span>
                      <InjuryBadge record={injury} compact />
                      {proj.played ? <em className="injury-badge injury-o">PLAYED</em> : null}
                    </b>
                    <small>
                      {row.player.team} · {positionLabel(row.player.pos)}
                      {isPracticeSquad(row.player.id) ? ' · PS' : ''}
                    </small>
                  </span>
                </div>
                <div className="rank-match">
                  <RankMatchup row={row} horizon={horizon} />
                </div>
                <div className="compare-statline rank-stats">
                  {compareStatPills(proj).map((pill) => (
                    <span key={pill}>{pill}</span>
                  ))}
                </div>
                <div className="rank-metrics">
                  <span>
                    <em>Avg</em>
                    <strong>{isUnavailable(injury.status) || row.player.team === 'FA' ? '—' : pts(row.points)}</strong>
                  </span>
                  <span>
                    <em>Floor</em>
                    <strong>{isUnavailable(injury.status) || row.player.team === 'FA' ? '—' : pts(row.floor)}</strong>
                  </span>
                  <span>
                    <em>Med</em>
                    <strong>{isUnavailable(injury.status) || row.player.team === 'FA' ? '—' : pts(row.median)}</strong>
                  </span>
                  <span>
                    <em>Ceil</em>
                    <strong>{isUnavailable(injury.status) || row.player.team === 'FA' ? '—' : pts(row.ceiling)}</strong>
                  </span>
                  <small className="rank-range">
                    {isUnavailable(injury.status) || row.player.team === 'FA' ? 'No projection' : proj.played ? (proj.actual ? `Week ${week} actual` : 'Played') : `${pts(row.floor)}–${pts(row.ceiling)}`}
                  </small>
                </div>
                <button
                  type="button"
                  className={added ? 'ghost on-toggle rank-compare-btn' : 'ghost rank-compare-btn'}
                  disabled={!added && compareFull}
                  onClick={() => onToggleCompare(row.player.id)}
                >
                  {added ? 'Added' : '+ Compare'}
                </button>
              </article>
            </div>
          )
        })}
        {rows.length === 0 ? <p className="lede">No players match this filter.</p> : null}
      </div>
    </section>
  )
}
