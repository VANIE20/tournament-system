import { useState } from 'react'
import TeamAvatar from './TeamAvatar'
import { tournamentStarted } from '../lib/tournamentLogic'

export default function TeamsTab({ state, isAdmin, onAddTeam, onRemoveTeam }) {
  const locked = tournamentStarted(state)
  const [name, setName] = useState('')
  const [logoUrl, setLogoUrl] = useState('')

  function handleAdd() {
    const trimmed = name.trim()
    if (!trimmed) return
    onAddTeam(trimmed, logoUrl.trim())
    setName('')
    setLogoUrl('')
  }

  return (
    <div className="panel">
      <h2>
        Teams <span className="team-count-badge">{state.teams.length} registered</span>
      </h2>
      <p className="sub">
        {isAdmin
          ? locked
            ? 'Games have started — the roster is locked. Use forfeit for no-shows, or reset the tournament to edit teams.'
            : "Add every team competing, with an optional logo URL. Order doesn't matter — seeding is simple ordered pairing."
          : 'Registered teams for this tournament.'}
      </p>
      {isAdmin && !locked && (
        <div className="add-row">
          <input
            type="text"
            placeholder="Team name, e.g. Alpha Wolves"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAdd()
            }}
          />
          <input
            type="text"
            placeholder="Logo URL (optional)"
            maxLength={300}
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
          />
          <button className="btn btn-primary" onClick={handleAdd}>
            Add Team
          </button>
        </div>
      )}
      {state.teams.length === 0 ? (
        <div className="empty">No teams added yet.</div>
      ) : (
        state.teams.map((t) => (
          <div className="team-row" key={t.id}>
            <span className="name" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <TeamAvatar team={t} />
              {t.name}
            </span>
            {isAdmin && !locked && (
              <button className="btn btn-danger btn-small" onClick={() => onRemoveTeam(t.id)}>
                Remove
              </button>
            )}
          </div>
        ))
      )}
    </div>
  )
}
