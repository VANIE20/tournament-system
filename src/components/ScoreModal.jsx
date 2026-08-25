import { useState } from 'react'
import { teamName } from '../lib/tournamentLogic'

export default function ScoreModal({ state, match, onClose, onSubmit }) {
  const [scoreA, setScoreA] = useState(match.scoreA !== null ? String(match.scoreA) : '')
  const [scoreB, setScoreB] = useState(match.scoreB !== null ? String(match.scoreB) : '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit() {
    const a = parseInt(scoreA, 10)
    const b = parseInt(scoreB, 10)
    if (Number.isNaN(a) || Number.isNaN(b) || a === b) {
      alert('Enter two different, valid scores.')
      return
    }
    setError('')
    setSubmitting(true)
    // onSubmit resolves with { ok, offline, error } once the save actually
    // reaches the server (or fails to). We only close the modal on success —
    // on failure the entered scores stay put so nothing is lost and the
    // person can just hit Save again once they're back online.
    const result = await onSubmit(match.id, a, b)
    setSubmitting(false)
    if (!result || !result.ok) {
      setError(
        result && result.offline
          ? "You're offline — the score wasn't saved. Reconnect and try again."
          : (result && result.error) || "Couldn't save — check your connection and try again."
      )
    }
  }

  return (
    <div className="modal-bg" onClick={submitting ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Enter Score</h3>
        <div className="mrow">
          <span>{teamName(state, match.teamA)}</span>
          <input type="number" min="0" value={scoreA} onChange={(e) => setScoreA(e.target.value)} disabled={submitting} />
        </div>
        <div className="mrow">
          <span>{teamName(state, match.teamB)}</span>
          <input type="number" min="0" value={scoreB} onChange={(e) => setScoreB(e.target.value)} disabled={submitting} />
        </div>
        {error && <div className="modal-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </button>
          <button className="btn btn-ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
