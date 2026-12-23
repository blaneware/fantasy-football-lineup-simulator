import { useState } from 'react'
import { monetization } from '../config/monetization'
import { rememberTnfBannerDismissal, shouldShowTnfBanner } from '../lib/tnfBanner'

export function TnfBanner() {
  const copy = monetization.tnfBanner
  const [visible, setVisible] = useState(() => shouldShowTnfBanner())

  if (!visible) return null

  function dismiss() {
    rememberTnfBannerDismissal()
    setVisible(false)
  }

  return (
    <div className="tnf-banner" role="region" aria-label="Thursday Night Football offer">
      <a href={copy.url} target="_blank" rel="noreferrer">
        {copy.message}
      </a>
      <button className="tnf-banner-dismiss" type="button" onClick={dismiss} aria-label={copy.dismissLabel}>
        ×
      </button>
    </div>
  )
}
