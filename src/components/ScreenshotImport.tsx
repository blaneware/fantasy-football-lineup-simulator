import { useEffect, useMemo, useRef, useState } from 'react'
import { PLAYERS } from '../data/players'
import { fillImportedLineup } from '../lib/importLineup'
import {
  mergeOcrParses,
  parseOcrRosterText,
  recognizeRosterImage,
  slotsForImportedPlayers,
  type OcrMatch,
  type OcrRosterParse,
} from '../lib/rosterOcr'
import type { ImportResult } from '../lib/importLineup'
import type { Player, ScoringSettings, SlotCounts } from '../lib/types'

function chosenPlayers(matches: OcrMatch[], removed: string[], picks: Record<string, string>): Player[] {
  const chosen: Player[] = []
  const used = new Set<string>()
  for (const match of matches) {
    if (removed.includes(match.id)) continue
    const pickedId = picks[match.id]
    const player = match.player ?? match.candidates.find((candidate) => candidate.id === pickedId) ?? null
    if (!player || used.has(player.id)) continue
    used.add(player.id)
    chosen.push(player)
  }
  return chosen
}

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
  const addRef = useRef<HTMLInputElement>(null)
  const lastIncoming = useRef<File | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const [rawText, setRawText] = useState('')
  const [parsedState, setParsedState] = useState<OcrRosterParse | null>(null)
  const [removed, setRemoved] = useState<string[]>([])
  const [picks, setPicks] = useState<Record<string, string>>({})
  const [swaps, setSwaps] = useState<Record<string, string>>({})
  const [textDirty, setTextDirty] = useState(false)

  const parsed = useMemo(() => {
    if (textDirty && rawText.trim()) return parseOcrRosterText(rawText)
    return parsedState
  }, [parsedState, rawText, textDirty])

  const reviewMatches = useMemo(() => {
    if (!parsed) return []
    return parsed.matches.map((match) => {
      const swapId = swaps[match.id]
      if (!swapId) return match
      const swapped = PLAYERS.find((player) => player.id === swapId)
      return swapped ? { ...match, player: swapped, candidates: [swapped], confidence: 1 } : match
    })
  }, [parsed, swaps])

  useEffect(() => {
    return () => {
      for (const url of previewUrls) URL.revokeObjectURL(url)
    }
  }, [previewUrls])

  async function readFiles(files: File[], append: boolean) {
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) {
      setError('Choose a roster screenshot image.')
      return
    }
    setBusy(true)
    setError(null)
    if (!append) {
      setRawText('')
      setParsedState(null)
      setRemoved([])
      setPicks({})
      setSwaps({})
      setTextDirty(false)
      setPreviewUrls((current) => {
        for (const url of current) URL.revokeObjectURL(url)
        return images.map((file) => URL.createObjectURL(file))
      })
    } else {
      setPreviewUrls((current) => [...current, ...images.map((file) => URL.createObjectURL(file))])
    }
    try {
      const parts: OcrRosterParse[] = []
      if (append && parsedState) parts.push(parsedState)
      for (let index = 0; index < images.length; index += 1) {
        const result = await recognizeRosterImage(images[index], (update) => {
          setStatus(`${images.length > 1 ? `Screenshot ${index + 1}/${images.length}: ` : ''}${update.status}`)
          setProgress((index + update.progress) / images.length)
        })
        parts.push(result)
      }
      const merged = mergeOcrParses(parts)
      setParsedState(merged)
      setRawText(merged.text)
      setTextDirty(false)
      setRemoved(merged.starterCount === 0 ? [] : merged.matches.filter((match) => match.bench).map((match) => match.id))
      if (merged.matches.length === 0) {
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
    void readFiles([incomingFile], false)
    // Incoming clipboard/file should be read once per File identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingFile])

  function togglePlayer(id: string) {
    setRemoved((current) => (
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    ))
  }

  function loadIntoSimulator() {
    if (!parsed) return
    const selected = reviewMatches.filter((match) => !removed.includes(match.id))
    const starterMatches = selected.filter((match) => !match.bench)
    const benchMatches = selected.filter((match) => match.bench)
    const loadMatches = starterMatches.length > 0 ? starterMatches : benchMatches
    const chosen = chosenPlayers(loadMatches, [], picks)
    if (chosen.length === 0) {
      setError('Select at least one recognized player.')
      return
    }
    const nextSlots = slotsForImportedPlayers(slots, chosen)
    onImport({
      source: 'Roster screenshot',
      slots: nextSlots,
      scoring,
      lineup: fillImportedLineup(nextSlots, chosen),
      unmatched: parsed.unmatched,
    })
  }

  const selectedCount = parsed
    ? chosenPlayers(reviewMatches.filter((match) => !removed.includes(match.id)), [], picks).length
    : 0
  const starters = reviewMatches.filter((match) => !match.bench)
  const bench = reviewMatches.filter((match) => match.bench)

  function renderMatch(match: OcrMatch) {
    const picked = picks[match.id]
    const player = match.player ?? match.candidates.find((candidate) => candidate.id === picked) ?? null
    const lowConfidence = match.confidence > 0 && match.confidence < 0.8
    return (
      <div key={match.id} className={`ocr-player${match.bench ? ' bench' : ''}${match.candidates.length > 1 && !player ? ' ambiguous' : ''}`}>
        <label className="ocr-player-main">
          <input
            type="checkbox"
            checked={!removed.includes(match.id) && Boolean(player)}
            disabled={!player}
            onChange={() => togglePlayer(match.id)}
          />
          <span>
            <b>{player ? player.name : match.unmatchedName || 'Pick player'}</b>
            <small>
              {player ? `${player.pos} · ${player.team}` : 'Ambiguous name — pick the right player'}
              {match.slotHint ? ` · ${match.slotHint}` : ''}
              {match.bench ? ' · Bench' : ' · Starter'}
              {lowConfidence ? ' · Check match' : ''}
            </small>
            <small className="ocr-source">From: {match.rawLine}</small>
          </span>
        </label>
        {match.candidates.length > 1 && (
          <div className="ocr-pick">
            <span className="ocr-warn">Pick player</span>
            <div className="ocr-pick-list">
              {match.candidates.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  className={`ghost ocr-chip${picked === candidate.id || player?.id === candidate.id ? ' on' : ''}`}
                  onClick={() => setPicks((current) => ({ ...current, [match.id]: candidate.id }))}
                >
                  {candidate.name} · {candidate.pos} {candidate.team}
                </button>
              ))}
            </div>
          </div>
        )}
        {player && (
          <label className="ocr-swap">
            Swap
            <select
              value={player.id}
              onChange={(event) => setSwaps((current) => ({ ...current, [match.id]: event.target.value }))}
            >
              {PLAYERS.filter((entry) => entry.pos === player.pos).map((entry) => (
                <option key={entry.id} value={entry.id}>{entry.name} · {entry.team}</option>
              ))}
            </select>
          </label>
        )}
      </div>
    )
  }

  return (
    <div className="import-body">
      <h3 className="ocr-heading">Upload screenshot of your roster for quick import</h3>
      <p className="lede">
        Works with ESPN, Yahoo, Sleeper, or other roster screenshots. Names are read on this device and loaded into the simulator so you can swap players and run sims.
      </p>
      <p className="hint">Your screenshot stays on this device. Nothing is uploaded. Add a second screenshot if starters and bench are split across screens.</p>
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
          const files = [...event.dataTransfer.files]
          if (files.length) void readFiles(files, Boolean(parsedState))
        }}
      >
        <input
          ref={inputRef}
          className="ocr-file"
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            const files = [...(event.target.files ?? [])]
            if (files.length) void readFiles(files, false)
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
      {previewUrls.map((url) => (
        <img key={url} className="ocr-preview" src={url} alt="Roster screenshot preview" />
      ))}
      {parsed && (
        <div className="ocr-review">
          <h3>Review recognized players</h3>
          <p className="hint">
            {selectedCount} selected · {parsed.starterCount} starters · {parsed.benchCount} bench
            {parsed.columnNote ? ` · ${parsed.columnNote}` : ''}
          </p>
          {starters.length > 0 && (
            <>
              <h4 className="ocr-section">Starters</h4>
              <div className="ocr-player-list">{starters.map(renderMatch)}</div>
            </>
          )}
          {bench.length > 0 && (
            <>
              <h4 className="ocr-section">Bench</h4>
              <p className="hint">
                {starters.length > 0
                  ? 'Bench players stay unchecked so they do not replace starters. Check any you want to load.'
                  : 'This screenshot looks like a bench. Check the players you want to load or swap.'}
              </p>
              <div className="ocr-player-list">{bench.map(renderMatch)}</div>
            </>
          )}
          {parsed.unmatched.length > 0 && (
            <div className="ocr-unmatched">
              <h4 className="ocr-section">Not found / Unmatched</h4>
              <p className="hint">{parsed.unmatchedLines.slice(0, 12).join(' · ') || parsed.unmatched.slice(0, 8).join(', ')}</p>
            </div>
          )}
          <input
            ref={addRef}
            className="ocr-file"
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              if (files.length) void readFiles(files, true)
              event.target.value = ''
            }}
          />
          <button className="ghost" type="button" disabled={busy} onClick={() => addRef.current?.click()}>
            + Add another screenshot
          </button>
          <details className="ocr-detected">
            <summary>View detected text</summary>
            <label className="field">
              Recognized text
              <textarea
                value={rawText}
                onChange={(event) => {
                  setRawText(event.target.value)
                  setRemoved([])
                  setPicks({})
                  setSwaps({})
                  setTextDirty(true)
                }}
                placeholder="Fix any misread names here"
              />
            </label>
            {parsed.unmatchedLines.length > 0 && (
              <p className="hint">Unmatched lines: {parsed.unmatchedLines.join(' | ')}</p>
            )}
          </details>
          <button className="primary" type="button" disabled={busy || selectedCount === 0} onClick={loadIntoSimulator}>
            Load into Simulator
          </button>
        </div>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  )
}
