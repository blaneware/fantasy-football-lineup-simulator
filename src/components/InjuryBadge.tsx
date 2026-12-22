import { INJURY_LABELS, INJURY_SHORT, injuryTitle } from '../lib/injuries'
import type { InjuryRecord } from '../lib/types'

export function InjuryBadge({
  record,
  compact = false,
}: {
  record: InjuryRecord
  compact?: boolean
}) {
  const label = compact ? INJURY_SHORT[record.status] : INJURY_LABELS[record.status]
  return (
    <em
      className={`injury-badge injury-${record.status.toLowerCase()}`}
      title={injuryTitle(record)}
    >
      {label}
      {!compact && record.bodyPart ? ` · ${record.bodyPart}` : ''}
    </em>
  )
}
