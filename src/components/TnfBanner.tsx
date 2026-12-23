import { useState } from 'react'
import { monetization } from '../config/monetization'
import { rememberTnfBannerDismissal, tnfBannerCopy, tnfBannerDismissed, tnfBannerIsLive } from '../lib/tnfBanner'

export function TnfBanner() {
  const [visible, setVisible] = useState(() => tnfBannerIsLive() && !tnfBannerDismissed())
  const copy = monetization.tnfBanner

  if (!visible) return null

  function dismiss() {
    rememberTnfBannerDismissal()
    setVisible(false)
  }

  return (
    <div className="tnf-banner" role="region" aria-label="Thursday Night Football start/sit offer">
      <a className="tnf-banner-link" href={copy.url} target="_blank" rel="noopener noreferrer">
        <span className="tnf-banner-copy">{tnfBannerCopy()}</span>
        <span className="tnf-banner-cta">{copy.cta}</span>
      </a>
      <button className="tnf-banner-close" type="button" onClick={dismiss} aria-label="Dismiss Thursday Night Football banner">
        ×
      </button>
    </div>
  )
}
