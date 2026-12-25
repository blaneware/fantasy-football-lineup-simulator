import { useEffect, useMemo, useRef, useState } from 'react'
import { fillImportedLineup } from '../lib/importLineup'
import { parseOcrRosterText, recognizeRosterImage } from '../lib/rosterOcr'
import type { ImportResult } from '../lib/importLineup'
import type { Player, ScoringSettings, SlotCounts } from '../lib/types'

export function ScreenshotImport({
  slots,
  scoring,
  onImport,
  incomingFile,
}: {
  slots: SlotCounts
  scoring: ScoringSettings
  onImport: (result: ImportResult) => void
  incomingFile?: File | null
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const lastIncoming = useRef<File | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [rawText, setRawText] = useState('')
  const [removed, setRemoved] = useState<string[]>([])
  const parsed = useMemo(() => (rawText.trim() ? parseOcrRosterText(rawText) : null), [rawText])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  async function readFile(file: File) {
    if (!file.type.startsWith('image/')) {
      setError('Choose a roster screenshot image.')
      return
    }
    setBusy(true)
    setError(null)
    setRawText('')
    setRemoved([])
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current)
      return URL.createObjectURL(file)
    })
    try {
      const result = await recognizeRosterImage(file, (update) => {
        setStatus(update.status)
        setProgress(update.progress)
      })
      setRawText(result.text)
      if (result.matched.length === 0) {
        setError('No simulator players were recognized. Edit the text below and try again.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that screenshot.')
    } finally {
      setBusy(false)
      setStatus(null)
      setProgress(0)
    }
  }

  useEffect(() => {
    if (!incomingFile || incomingFile === lastIncoming.current) return
    lastIncoming.current = incomingFile
    void readFile(incomingFile)
  }, [incomingFile])

  function togglePlayer(player: Player) {
    setRemoved((current) => (
      current.includes(player.id) ? current.filter((id) => id !== player.id) : [...current, player.id]
    ))
  }

  function loadIntoSimulator() {
    if (!parsed) return
    const chosen = parsed.matched.filter((player) => !removed.includes(player.id))
    if (chosen.length === 0) {
      setError('Select at least one recognized player.')
      return
    }
    onImport({
      source: 'Roster screenshot',
      slots,
      scoring,
      lineup: fillImportedLineup(slots, chosen),
      unmatched: parsed.unmatched,
    })
  }

  const chosenCount = parsed ? parsed.matched.filter((player) => !removed.includes(player.id)).length : 0

  return (
    <div className="import-body">
      <h3 className="ocr-heading">Upload screenshot of your roster for quick import</h3>
      <p className="lede">
        Works with ESPN, Yahoo, Sleeper, or other roster screenshots. Names are read on this device and loaded into the simulator so you can swap players and run sims.
      </p>
      <p className="hint">Your screenshot stays on this device. Nothing is uploaded.</p>
      <div
        className={`ocr-drop${dragOver ? ' on' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragOver(false)
          const file = event.dataTransfer.files[0]
          if (file) void readFile(file)
        }}
      >
        <input
          ref={inputRef}
          className="ocr-file"
          type="file"
          accept="image/*"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void readFile(file)
            event.target.value = ''
          }}
        />
        <button className="primary" type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? 'Reading screenshot…' : 'Upload roster screenshot'}
        </button>
        <p className="hint">On a phone, pick the screenshot from your photo library. On a computer, drop an image here or paste with Ctrl+V.</p>
      </div>
      {busy && (
        <div className="ocr-progress" role="status" aria-live="polite">
          <div className="ocr-progress-bar"><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          <p className="hint">{status || 'Reading screenshot'} · {Math.round(progress * 100)}%</p>
        </div>
      )}
      {previewUrl && <img className="ocr-preview" src={previewUrl} alt="Roster screenshot preview" />}
      {parsed && (
        <div className="ocr-review">
          <h3>Review recognized players</h3>
          <p className="hint">{chosenCount} selected · {parsed.matched.length} matched</p>
          <div className="ocr-player-list">
            {parsed.matched.map((player) => (
              <label key={player.id} className="ocr-player">
                <input
                  type="checkbox"
                  checked={!removed.includes(player.id)}
                  onChange={() => togglePlayer(player)}
                />
                <span>
                  <b>{player.name}</b>
                  <small>{player.pos} · {player.team}</small>
                </span>
              </label>
            ))}
          </div>
          {parsed.unmatched.length > 0 && (
            <p className="hint">Unmatched: {parsed.unmatched.slice(0, 8).join(', ')}{parsed.unmatched.length > 8 ? '…' : ''}</p>
          )}
          <label className="field">
            Recognized text
            <textarea
              value={rawText}
              onChange={(event) => {
                setRawText(event.target.value)
                setRemoved([])
              }}
              placeholder="Fix any misread names here"
            />
          </label>
          <button className="primary" type="button" disabled={busy || chosenCount === 0} onClick={loadIntoSimulator}>
            Load into Simulator
          </button>
        </div>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  )
}
