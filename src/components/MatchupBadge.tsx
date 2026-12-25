import { matchupBadgeClass, matchupLabel } from '../lib/matchup'
import type { PlayerProjection } from '../lib/types'

export function MatchupBadge({ proj }: { proj: PlayerProjection }) {
  return (
    <em className={`badge ${matchupBadgeClass(proj)}`} title={matchupLabel(proj)}>
      {proj.bye ? 'BYE' : `${matchupLabel(proj)} · ${proj.grade}`}
    </em>
  )
}
