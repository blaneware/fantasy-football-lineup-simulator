import { useEffect, useId, useRef, useState } from 'react'
import { isLiveOffer, monetization } from '../config/monetization'
import {
  isSupportPopupPreview,
  isSupportPopupReset,
  rememberSupportPopupDismissal,
  resetSupportPopupDismissal,
  shouldOfferSupportPopup,
} from '../lib/supportPopup'

const FOCUSABLE = 'a[href], button:not([disabled])'
const BLANE_AVATAR_SRC = `${import.meta.env.BASE_URL}blane-avatar.jpg`

function initialEligibility(): boolean {
  if (isSupportPopupReset()) resetSupportPopupDismissal()
  return shouldOfferSupportPopup()
}

export function SupportPopup({ blocked }: { blocked: boolean }) {
  const titleId = useId()
  const bodyId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const interruptedRef = useRef(false)
  const [eligible] = useState(initialEligibility)
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const copy = monetization.supportPopup
  const tipLive = isLiveOffer({ enabled: monetization.tipJar.enabled, url: copy.tipUrl })

  useEffect(() => {
    if (!eligible) return
    const timer = window.setTimeout(() => setReady(true), copy.delayMs)
    return () => window.clearTimeout(timer)
  }, [copy.delayMs, eligible])

  useEffect(() => {
    if (blocked && !open && !isSupportPopupPreview()) interruptedRef.current = true
  }, [blocked, open])

  useEffect(() => {
    if (!eligible || !ready) return
    if (interruptedRef.current && !isSupportPopupPreview()) {
      setOpen(false)
      return
    }
    setOpen(!blocked)
  }, [blocked, eligible, ready])

  useEffect(() => {
    if (!open) return

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const dialog = dialogRef.current
    const initial = dialog?.querySelector<HTMLElement>('[data-autofocus]') ?? dialog
    initial?.focus()

    function dismiss() {
      rememberSupportPopupDismissal()
      setOpen(false)
      setReady(false)
    }

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        dismiss()
        return
      }
      if (event.key !== 'Tab' || !dialog) return
      const focusable = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  }, [open])

  function closeAndRemember() {
    rememberSupportPopupDismissal()
    setOpen(false)
    setReady(false)
  }

  if (!open) return null

  return (
    <div className="modal-backdrop support-backdrop" onClick={closeAndRemember} role="presentation">
      <div
        ref={dialogRef}
        className="modal support-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="support-close"
          type="button"
          onClick={closeAndRemember}
          aria-label="Close support popup"
          data-autofocus
        >
          ×
        </button>
        <div className="support-welcome">
          {avatarFailed ? (
            <span className="support-avatar support-avatar-fallback" aria-hidden="true">BW</span>
          ) : (
            <img
              className="support-avatar"
              src={BLANE_AVATAR_SRC}
              alt="Blane"
              width={72}
              height={72}
              onError={() => setAvatarFailed(true)}
            />
          )}
          <p className="support-handle">@theblaneware</p>
          <h2 id={titleId}>Thanks for visiting!</h2>
          <p id={bodyId} className="lede support-thanks">
            Hey — thanks for stopping by! I built this free 10K-sim tool to make start/sit calls faster and clearer.
            Trust your gut and good luck 🤘 — Blane (@theblaneware)
          </p>
        </div>
        <p className="eyebrow">{copy.eyebrow}</p>
        <h3 className="support-offer-title">{copy.title}</h3>
        <p className="lede">{copy.body}</p>
        <p className="support-pay-label">{copy.paymentLabel}</p>
        <div className="support-pay-row" aria-label="Accepted payment methods">
          {copy.paymentMethods.map((method) => (
            <span key={method} className="support-pay-badge">{method}</span>
          ))}
        </div>
        <p className="support-pay-note">{copy.paymentNote}</p>
        <div className="support-actions">
          <a
            className="primary link-btn support-cta"
            href={copy.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={closeAndRemember}
          >
            {copy.cta}
          </a>
          {tipLive ? (
            <a
              className="ghost link-btn support-tip"
              href={copy.tipUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={closeAndRemember}
            >
              {copy.tipCta}
            </a>
          ) : null}
          <button className="ghost support-dismiss" type="button" onClick={closeAndRemember}>
            {copy.dismiss}
          </button>
        </div>
      </div>
    </div>
  )
}
