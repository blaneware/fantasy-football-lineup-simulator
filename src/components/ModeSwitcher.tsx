export type SimMode = 'player' | 'lineup' | 'rankings'

export function ModeSwitcher({
  mode,
  onChange,
  compact = false,
}: {
  mode: SimMode
  onChange: (mode: SimMode) => void
  compact?: boolean
}) {
  return (
    <section
      className={`mode-switch ${compact ? 'compact' : ''}`}
      aria-label="Choose a simulation type"
    >
      {!compact ? (
        <p className="mode-switch-label">Choose a simulation</p>
      ) : null}
      <div className="mode-switch-grid" role="tablist" aria-label="Simulation mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'player'}
          className={`mode-card ${mode === 'player' ? 'on' : ''}`}
          onClick={() => onChange('player')}
        >
          <span className="mode-icon" aria-hidden="true">1v1</span>
          <span className="mode-copy">
            <strong>
              <span className="mode-title-full">Player vs. Player · Start or Sit</span>
              <span className="mode-title-short">Start/Sit</span>
            </strong>
            <small>Who should I start? Compare 2, 3, or 4 players across 10,000 sims.</small>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'lineup'}
          className={`mode-card ${mode === 'lineup' ? 'on' : ''}`}
          onClick={() => onChange('lineup')}
        >
          <span className="mode-icon" aria-hidden="true">VS</span>
          <span className="mode-copy">
            <strong>
              <span className="mode-title-full">Lineup vs. Lineup</span>
              <span className="mode-title-short">Lineup</span>
            </strong>
            <small>Import or build your full lineup vs. your opponent (10,000 sims)</small>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'rankings'}
          className={`mode-card ${mode === 'rankings' ? 'on' : ''}`}
          onClick={() => onChange('rankings')}
        >
          <span className="mode-icon" aria-hidden="true">RK</span>
          <span className="mode-copy">
            <strong>
              <span className="mode-title-full">Rankings, Projections & Stats</span>
              <span className="mode-title-short">Rankings</span>
            </strong>
            <small>Weekly and ROS ranks, tiers, floors, ceilings, and key stats.</small>
          </span>
        </button>
      </div>
    </section>
  )
}
