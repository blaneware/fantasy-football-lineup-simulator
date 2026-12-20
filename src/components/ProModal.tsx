import { monetization } from '../config/monetization'

export function ProModal({ onClose, onWaitlist }: { onClose: () => void; onWaitlist: () => void }) {
  const checkout = monetization.pro.checkoutUrl
  const waitlist = monetization.pro.waitlistUrl

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pro-title" onClick={(event) => event.stopPropagation()}>
        <div className="panel-head">
          <div>
            <p className="eyebrow">Optional upgrade</p>
            <h2 id="pro-title">Go Pro · {monetization.pro.priceLabel}</h2>
            <p>The weekly simulator, start/sit verdict, and share tools stay free. Pro is optional automation for managers who want more.</p>
          </div>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>
        <ul className="pro-features">
          {monetization.pro.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
        <div className="quick-row">
          {checkout ? (
            <a className="primary link-btn" href={checkout} target="_blank" rel="noreferrer">
              Upgrade · {monetization.pro.priceLabel}
            </a>
          ) : waitlist ? (
            <a className="primary link-btn" href={waitlist} target="_blank" rel="noreferrer">
              Join the Pro waitlist
            </a>
          ) : (
            <button className="primary" onClick={onWaitlist}>
              Join the Pro waitlist
            </button>
          )}
          <button className="ghost" onClick={onClose}>Keep using free</button>
        </div>
      </div>
    </div>
  )
}
