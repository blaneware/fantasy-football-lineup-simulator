import { useMemo, useState } from 'react'
import { InjuryBadge } from './InjuryBadge'
import { MatchupBadge } from './MatchupBadge'
import { PlayerAvatar } from './PlayerAvatar'
import { pts } from '../lib/format'
import { injuryFor } from '../lib/injuries'
import { MATCHUP_RANK_LEGEND } from '../lib/matchup'
import { COMPARE_MAX_PLAYERS } from '../lib/playerCompare'
import { positionClass, positionLabel } from '../lib/positions'
import {
  buildRankingsRows,
  filterAndSortRankings,
  pillProjection,
  rankingsWithTiers,
  rosCaption,
  rosRangeLabel,
  weeklyCaption,
  type RankingsHorizon,
  type RankingsSortKey,
} from '../lib/rankings'
import { scoringLabel } from '../lib/scoring'
import { compareStatPills } from '../lib/statLine'
import { teamAccentBorder } from '../lib/teamAccent'
import type { InjuryRecord, PosFilter, ScoringSettings } from '../lib/types'

const POS_FILTERS: PosFilter[] = ['ALL', 'QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DST']
const SORTS: Array<{ key: RankingsSortKey; label: string }> = [
  { key: 'rank', label: 'Rank' },
  { key: 'proj', label: 'Proj/Avg' },
  { key: 'floor', label: 'Floor 15%' },
  { key: 'median', label: 'Median' },
  { key: 'ceiling', label: 'Ceiling 85%' },
]

export function RankingsBoard({
  week,
  scoring,
  liveInjuries,
  compareIds,
  onToggleCompare,
  onOpenCompare,
}: {
  week: number
  scoring: ScoringSettings
  liveInjuries: Record<string, InjuryRecord> | null
  compareIds: string[]
  onToggleCompare: (playerId: string) => void
  onOpenCompare: () => void
}) {
  const [horizon, setHorizon] = useState<RankingsHorizon>('week')
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL')
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<RankingsSortKey>('proj')
  const [hideUnavailable, setHideUnavailable] = useState(true)

  const rows = useMemo(
    () => buildRankingsRows(week, scoring, horizon, liveInjuries, injuryFor),
    [week, scoring, horizon, liveInjuries],
  )
  const ranked = useMemo(() => {
    const filtered = filterAndSortRankings(rows, {
      week,
      scoring,
      horizon,
      posFilter,
      query,
      hideUnavailable,
      sortKey,
      liveInjuries,
      injuryFor,
    })
    return rankingsWithTiers(filtered, sortKey)
  }, [rows, week, scoring, horizon, posFilter, query, hideUnavailable, sortKey, liveInjuries])

  const scoringName = scoringLabel(scoring)
  const horizonLabel = horizon === 'week' ? `Week ${week}` : `ROS (${rosRangeLabel(week)})`
  const caption = horizon === 'week' ? weeklyCaption(week) : rosCaption(week)
  const showDstNote = posFilter === 'ALL' || posFilter === 'DST'
  const selected = new Set(compareIds)

  return (
    <section className="panel rankings-panel" id="rankings-board" aria-label="Rankings, projections, and stats">
      <div className="panel-head">
        <div>
          <p className="eyebrow">{horizonLabel} · {scoringName}</p>
          <h2>Rankings, Projections & Stats</h2>
          <p>{caption}. Floor, median, and ceiling follow the same simulator model as Start/Sit.</p>
        </div>
      </div>

      <div className="rankings-toolbar">
        <div className="seg compact" role="group" aria-label="Weekly or rest of season">
          <button type="button" className={horizon === 'week' ? 'on' : ''} onClick={() => setHorizon('week')}>
            Week {week}
          </button>
          <button type="button" className={horizon === 'ros' ? 'on' : ''} onClick={() => setHorizon('ros')}>
            ROS ({rosRangeLabel(week)})
          </button>
        </div>
        <button
          type="button"
          className={`ghost hide-out-pill ${hideUnavailable ? 'on-toggle' : ''}`}
          aria-pressed={hideUnavailable}
          onClick={() => setHideUnavailable((value) => !value)}
        >
          Hide OUT / IR
        </button>
      </div>

      <p className="rankings-caption">{caption}</p>
      <p className="compare-legend">{MATCHUP_RANK_LEGEND}</p>

      <input
        className="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search player or team"
        aria-label="Search rankings by player or team"
      />

      <div className="filters rankings-filters">
        {POS_FILTERS.map((filter) => (
          <button
            key={filter}
            type="button"
            className={`${posFilter === filter ? 'on' : ''} ${filter !== 'ALL' ? `pos-${positionClass(filter)}` : ''}`.trim()}
            onClick={() => setPosFilter(filter)}
          >
            {filter === 'DST' ? 'D/ST' : filter}
          </button>
        ))}
      </div>

      <div className="rankings-sort" role="group" aria-label="Sort rankings">
        {SORTS.map((sort) => (
          <button
            key={sort.key}
            type="button"
            className={sortKey === sort.key || (sort.key === 'rank' && sortKey === 'proj') ? 'on' : ''}
            onClick={() => setSortKey(sort.key === 'rank' ? 'proj' : sort.key)}
          >
            {sort.label}
          </button>
        ))}
      </div>

      <div className="rankings-head" aria-hidden="true">
        <span>Rank</span>
        <span>Player</span>
        <span>Matchup</span>
        <span>Proj/Avg</span>
        <span>Floor</span>
        <span>Median</span>
        <span>Ceiling</span>
        <span>Compare</span>
      </div>

      <div className="rankings-list">
        {ranked.map((row, index) => {
          const injury = injuryFor(row.player.id, liveInjuries)
          const pills = compareStatPills(pillProjection(row, week))
          const added = selected.has(row.player.id)
          const showTier = index === 0 || ranked[index - 1]?.tier !== row.tier
          return (
            <div key={row.player.id}>
              {showTier ? <div className="rankings-tier">Tier {row.tier}</div> : null}
              <article
                className={`rankings-row ${row.unavailable ? 'unavailable' : ''} ${added ? 'added' : ''}`}
                style={teamAccentBorder(row.player.team)}
              >
                <span className="rankings-rank">#{row.rank}</span>
                <div className="rankings-player">
                  <PlayerAvatar player={row.player} size="compact" eager={index < 12} />
                  <div className="rankings-who">
                    <b>
                      <span className="player-name">{row.player.name}</span>
                      <InjuryBadge record={injury} compact />
                    </b>
                    <small>
                      {row.player.team} · {positionLabel(row.player.pos)}
                    </small>
                    <span className={`pos-pill pos-${positionClass(row.player.pos)}`}>{positionLabel(row.player.pos)}</span>
                  </div>
                </div>
                <div className="rankings-match">
                  {horizon === 'week' ? (
                    <MatchupBadge proj={row.weekly} />
                  ) : (
                    <em className={`badge ${row.matchup.badgeClass}`} title={row.matchup.opponents.join(', ') || row.matchup.label}>
                      {row.matchup.bye ? row.matchup.label : `${row.matchup.label} · ${row.matchup.grade}`}
                    </em>
                  )}
                </div>
                <div className="rankings-stats">
                  {pills.map((pill) => (
                    <span key={pill}>{pill}</span>
                  ))}
                </div>
                <div className="rankings-metrics">
                  <span><em>Avg</em><strong>{pts(row.points)}</strong></span>
                  <span><em>Floor</em><strong>{pts(row.floor)}</strong></span>
                  <span><em>Median</em><strong>{pts(row.median)}</strong></span>
                  <span><em>Ceil</em><strong>{pts(row.ceiling)}</strong></span>
                  <span className="rankings-range">Avg {pts(row.points)} · {pts(row.floor)}–{pts(row.ceiling)}</span>
                </div>
                <button
                  type="button"
                  className={`ghost rankings-compare ${added ? 'on-toggle' : ''}`}
                  onClick={() => onToggleCompare(row.player.id)}
                  disabled={!added && compareIds.length >= COMPARE_MAX_PLAYERS}
                >
                  {added ? 'Added' : '+ Compare'}
                </button>
              </article>
            </div>
          )
        })}
        {ranked.length === 0 ? <p className="lede">No players match this filter.</p> : null}
      </div>

      {showDstNote ? (
        <p className="rankings-footnote">
          D/ST FF, SAF, and yds agn are simulator-modeled estimates from sacks, fumble recoveries, and points allowed.
          They are not imported from an external rankings feed.
        </p>
      ) : null}

      {compareIds.length > 0 ? (
        <div className="rankings-compare-bar">
          <span>{compareIds.length} selected · max {COMPARE_MAX_PLAYERS}</span>
          <button type="button" className="primary" onClick={onOpenCompare}>
            Compare {compareIds.length} player{compareIds.length === 1 ? '' : 's'} →
          </button>
        </div>
      ) : null}
    </section>
  )
}
