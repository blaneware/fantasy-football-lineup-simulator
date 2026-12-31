import { useState } from 'react'
import { monetization } from '../config/monetization'
import { rememberTnfBannerDismissal, tnfBannerCopy, tnfBannerDismissed, tnfBannerIsLive } from '../lib/tnfBanner'

export function TnfBanner({ week, scheduleRevision = 0 }: { week: number; scheduleRevision?: number }) {
  const [dismissed, setDismissed] = useState(() => tnfBannerDismissed())
  const copy = monetization.tnfBanner
  void scheduleRevision
  const visible = !dismissed && tnfBannerIsLive(week)

  if (!visible) return null

  function dismiss() {
    rememberTnfBannerDismissal()
    setDismissed(true)
  }

  return (
    <div className="tnf-banner" role="region" aria-label="Thursday Night Football start/sit offer">
      <a className="tnf-banner-link" href={copy.url} target="_blank" rel="noopener noreferrer">
        <span className="tnf-banner-copy">{tnfBannerCopy(week)}</span>
        <span className="tnf-banner-cta">{copy.cta}</span>
      </a>
      <button className="tnf-banner-close" type="button" onClick={dismiss} aria-label="Dismiss Thursday Night Football banner">
        ×
      </button>
    </div>
  )
}
