import { useState } from 'react'
import { teamName } from '../lib/tournamentLogic'

export default function ScoreModal({ state, match, onClose, onSubmit }) {
  const [scoreA, setScoreA] = useState(match.scoreA !== null ? String(match.scoreA) : '')
  const [scoreB, setScoreB] = useState(match.scoreB !== null ? String(match.scoreB) : '')

  function handleSubmit() {
    const a = parseInt(scoreA, 10)
    const b = parseInt(scoreB, 10)
    if (Number.isNaN(a) || Number.isNaN(b) || a === b) {
      alert('Enter two different, valid scores.')
      return
    }
    onSubmit(match.id, a, b)
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Enter Score</h3>
        <div className="mrow">
          <span>{teamName(state, match.teamA)}</span>
          <input type="number" min="0" value={scoreA} onChange={(e) => setScoreA(e.target.value)} />
        </div>
        <div className="mrow">
          <span>{teamName(state, match.teamB)}</span>
          <input type="number" min="0" value={scoreB} onChange={(e) => setScoreB(e.target.value)} />
        </div>
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={handleSubmit}>
            Save
          </button>
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
