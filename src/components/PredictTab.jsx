import { useState } from 'react'
import TeamAvatar from './TeamAvatar'
import { usePredictions } from '../hooks/usePredictions'

export default function PredictTab({ state }) {
  const { counts, myVote, loaded, submitting, error, submitVote } = usePredictions()
  const teams = state.teams
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const [pendingTeam, setPendingTeam] = useState(null)

  async function handleConfirm() {
    if (!pendingTeam) return
    const teamId = pendingTeam.id
    setPendingTeam(null)
    await submitVote(teamId)
  }

  return (
    <div className="panel">
      <h2>Predict the Champion</h2>
      <p className="sub">
        {myVote
          ? "You've locked in your prediction — one vote per device."
          : "Pick who you think takes the whole tournament. One vote per device, and you can't change it after submitting."}
      </p>
      {!loaded ? (
        <div className="empty">Loading…</div>
      ) : teams.length === 0 ? (
        <div className="empty">No teams to predict yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {teams.map((t) => {
            const count = counts[t.id] || 0
            const pct = total ? Math.round((count / total) * 100) : 0
            const mine = myVote === t.id
            return (
              <div
                key={t.id}
                className="team-row"
                style={{ position: 'relative', overflow: 'hidden', alignItems: 'center' }}
              >
                {myVote && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: `${pct}%`,
                      background: mine ? 'rgba(34,197,94,0.15)' : 'var(--panel-alt)',
                      transition: 'width 0.3s ease',
                    }}
                  />
                )}
                <span
                  className="name"
                  style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10 }}
                >
                  <TeamAvatar team={t} />
                  {t.name}
                  {mine && (
                    <span className="team-count-badge" style={{ fontSize: 11 }}>
                      your pick
                    </span>
                  )}
                </span>
                <span style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10 }}>
                  {myVote ? (
                    <span className="sub">
                      {count} vote{count === 1 ? '' : 's'} · {pct}%
                    </span>
                  ) : (
                    <button
                      className="btn btn-primary btn-small"
                      disabled={submitting}
                      onClick={() => setPendingTeam(t)}
                    >
                      {submitting ? 'Submitting…' : 'Predict Winner'}
                    </button>
                  )}
                </span>
              </div>
            )
          })}
        </div>
      )}
      {error && (
        <div className="modal-error" style={{ marginTop: 8 }}>
          {error}
        </div>
      )}
      {myVote && (
        <p className="sub" style={{ marginTop: 12 }}>
          {total} prediction{total === 1 ? '' : 's'} so far.
        </p>
      )}
      {pendingTeam && (
        <div className="modal-bg" onClick={submitting ? undefined : () => setPendingTeam(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Confirm Your Prediction</h3>
            <p className="sub">
              Lock in <strong>{pendingTeam.name}</strong> as your pick? This can't be changed
              afterward.
            </p>
            <div className="modal-actions">
              <button className="btn btn-primary" onClick={handleConfirm} disabled={submitting}>
                {submitting ? 'Submitting…' : 'Confirm Pick'}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setPendingTeam(null)}
                disabled={submitting}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}