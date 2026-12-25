import { useEffect, useRef, useState, type FormEvent } from 'react'
import { isLiveOffer, monetization } from '../config/monetization'
import { loadEmailSignup } from '../lib/emailCapture'
import {
  WAITLIST_SCORING_FORMATS,
  loadProWaitlist,
  loadSavedSleeperUsername,
  scoringFormatFromSettings,
  submitProWaitlist,
  validateWaitlistInput,
  waitlistConfirmationCopy,
  waitlistFormConfigured,
  type WaitlistScoringFormat,
} from '../lib/proWaitlist'
import type { ScoringSettings } from '../lib/types'

export function ProModal({
  scoring,
  onClose,
}: {
  scoring: ScoringSettings
  onClose: () => void
}) {
  const checkout = monetization.pro.checkoutUrl
  const existing = loadProWaitlist()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [email, setEmail] = useState(() => existing?.email ?? loadEmailSignup()?.email ?? '')
  const [waitlistScoring, setWaitlistScoring] = useState<WaitlistScoringFormat>(
    () => existing?.scoring ?? scoringFormatFromSettings(scoring),
  )
  const [sleeperUsername, setSleeperUsername] = useState(
    () => existing?.sleeperUsername || loadSavedSleeperUsername(),
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [signup, setSignup] = useState(existing)
  const formLive = waitlistFormConfigured()
  const breakdownLive = isLiveOffer(monetization.playoffBreakdown)
  const tipLive = isLiveOffer(monetization.tipJar)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [signup])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const nextError = validateWaitlistInput({
      email,
      scoring: waitlistScoring,
      sleeperUsername,
    })
    if (nextError) {
      setError(nextError)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const saved = await submitProWaitlist({
        email,
        scoring: waitlistScoring,
        sleeperUsername,
      })
      setSignup(saved)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save waitlist interest.')
    } finally {
      setBusy(false)
    }
  }

  const confirmation = signup ? waitlistConfirmationCopy(signup.delivery) : null

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal pro-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pro-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="panel-head">
          <div>
            <p className="eyebrow">Planned for 2027 · {monetization.pro.priceLabel}</p>
            <h2 id="pro-title">Weekly Custom Roster Brief</h2>
            <p>The weekly simulator stays free. Pro is a planned Tuesday brief for your roster.</p>
          </div>
          <button className="ghost" type="button" onClick={onClose}>Close</button>
        </div>

        <div className="pro-modal-scroll" ref={scrollRef}>
          <p className="lede pro-pitch">
            Arriving for 2027 around 7 AM CST, right after Monday Night Football: new injuries,
            depth-chart and starter shifts, snap and touch-share swings, trades, schedule changes,
            and early start/sit flags for the upcoming week.
          </p>
          <p className="hint pro-pricing">
            Planned pricing to test: {monetization.pro.plannedPricing}. Checkout is not live yet.
          </p>
          <p className="hint pro-disclaimer">
            Insights and projections only — never a guarantee of fantasy or betting results.
            Trust your gut and good luck 🤘
          </p>

          {checkout ? null : confirmation && signup ? (
            <div className="pro-confirm">
              <h3>{confirmation.title}</h3>
              <p className="lede">{confirmation.body}</p>
              <p className="hint">
                {signup.email} · {signup.scoring}
                {signup.sleeperUsername ? ` · Sleeper @${signup.sleeperUsername}` : ''}
              </p>
            </div>
          ) : (
            <form id="pro-waitlist-form" className="pro-waitlist-form" noValidate onSubmit={(event) => void onSubmit(event)}>
              <p className="hint">
                {formLive
                  ? 'Signups use this site’s existing form and are also saved on this device. No confirmation email is sent from this page.'
                  : 'Preview mode: signups stay on this device until a form endpoint is connected. Nothing is emailed from this page.'}
              </p>
              <label className="field">
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                />
              </label>
              <fieldset className="pro-scoring">
                <legend>Scoring format</legend>
                <div className="seg" role="radiogroup" aria-label="Scoring format">
                  {WAITLIST_SCORING_FORMATS.map((format) => (
                    <button
                      key={format}
                      type="button"
                      className={waitlistScoring === format ? 'on' : ''}
                      aria-pressed={waitlistScoring === format}
                      onClick={() => setWaitlistScoring(format)}
                    >
                      {format}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="field">
                Sleeper username (optional)
                <input
                  value={sleeperUsername}
                  onChange={(event) => setSleeperUsername(event.target.value)}
                  autoComplete="username"
                  placeholder="e.g. ffballers"
                />
              </label>
              {error && <p className="form-error">{error}</p>}
            </form>
          )}

          {(breakdownLive || tipLive) && (
            <div className="pro-support">
              <div className="quick-row">
                {breakdownLive && (
                  <a
                    className="ghost link-btn"
                    href={monetization.playoffBreakdown.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {monetization.playoffBreakdown.cta}
                  </a>
                )}
                {tipLive && (
                  <a
                    className="tip-link"
                    href={monetization.tipJar.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {monetization.tipJar.label}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="pro-modal-footer">
          {checkout ? (
            <div className="quick-row">
              <a className="primary link-btn" href={checkout} target="_blank" rel="noreferrer">
                Upgrade · {monetization.pro.priceLabel}
              </a>
              <button className="ghost" type="button" onClick={onClose}>Keep using free</button>
            </div>
          ) : confirmation && signup ? (
            <div className="quick-row">
              <button className="primary" type="button" onClick={onClose}>Back to the simulator</button>
              <button
                className="ghost"
                type="button"
                onClick={() => {
                  setSignup(null)
                  setError(null)
                }}
              >
                Update waitlist details
              </button>
            </div>
          ) : (
            <div className="quick-row">
              <button className="primary" type="submit" form="pro-waitlist-form" disabled={busy}>
                {busy ? 'Saving…' : 'Join the 2027 waitlist'}
              </button>
              <button className="ghost" type="button" onClick={onClose}>Keep using free</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
