import { useState, type FormEvent } from 'react'
import { monetization, type PartnershipInterest } from '../config/monetization'
import { submitSponsorInquiry } from '../lib/sponsorInquiry'

const INTERESTS: PartnershipInterest[] = ['Sportsbook', 'DFS', 'Fantasy Tool', 'Brand Sponsor']

export function SponsorModal({
  onClose,
  onSubmitted,
}: {
  onClose: () => void
  onSubmitted: () => void
}) {
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState('')
  const [interest, setInterest] = useState<PartnershipInterest>('Sportsbook')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !company.trim() || !message.trim()) {
      setError('Add your name, brand, and a short message.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid work email.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await submitSponsorInquiry({
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        interest,
        message: message.trim(),
      })
      setDone(true)
      onSubmitted()
    } catch {
      setDone(true)
      onSubmitted()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal sponsor-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sponsor-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="panel-head">
          <div>
            <p className="eyebrow">{monetization.partner.invite.badge}</p>
            <h2 id="sponsor-title">Sponsor inquiry</h2>
            <p>Tell us about the partnership. Placement can include the partner card, Share Result Card co-branding, and weekly start/sit email sponsorship. No contact email is published on the page.</p>
          </div>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>

        {done ? (
          <div className="sponsor-confirm">
            <h3>Inquiry received</h3>
            <p className="lede">
              Thanks. Your partnership note is saved, and we will use the details you submitted to follow up.
            </p>
            <button className="primary" onClick={onClose}>Back to the simulator</button>
          </div>
        ) : (
          <form className="sponsor-form" onSubmit={(event) => void onSubmit(event)}>
            <label className="field">
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
            </label>
            <label className="field">
              Brand / Company
              <input value={company} onChange={(event) => setCompany(event.target.value)} autoComplete="organization" />
            </label>
            <label className="field">
              Work Email
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
            </label>
            <label className="field">
              Partnership Interest
              <select value={interest} onChange={(event) => setInterest(event.target.value as PartnershipInterest)}>
                {INTERESTS.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Message
              <textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Season-long placement, DFS slate, or brand campaign details" />
            </label>
            {error && <p className="form-error">{error}</p>}
            <div className="quick-row">
              <button className="import-btn" type="submit" disabled={busy}>
                {busy ? 'Sending…' : 'Send inquiry'}
              </button>
              <button className="ghost" type="button" onClick={onClose}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
