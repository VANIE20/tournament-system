import { useState } from 'react'
import TeamAvatar from './TeamAvatar'
import { tournamentStarted } from '../lib/tournamentLogic'

function LeaderLink({ token }) {
  const [copied, setCopied] = useState(false)
  const url = `${window.location.origin}/leader/${token}`

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // Clipboard API can fail (permissions, insecure context) — the title
      // attribute below still shows the raw URL so it can be copied by hand.
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button className="btn btn-ghost btn-small" onClick={handleCopy} title={url}>
      {copied ? 'Copied!' : 'Copy Leader Link'}
    </button>
  )
}

export default function TeamsTab({ state, isAdmin, onAddTeam, onRemoveTeam, onRegenerateLeaderToken, onRenameTeam }) {
  const locked = tournamentStarted(state)
  const [maxMembers, setMaxMembers] = useState('')
  const [expandedId, setExpandedId] = useState(null)

  function handleAdd() {
    const cap = maxMembers.trim() ? Math.max(1, parseInt(maxMembers, 10) || 0) : null
    onAddTeam(cap)
    setMaxMembers('')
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
            : 'Create a team slot with an optional member cap, then send the leader link to that team\'s captain — they pick the team name, logo, and roster.'
          : 'Registered teams for this tournament.'}
      </p>
      {isAdmin && !locked && (
        <div className="add-row">
          <input
            type="number"
            min={1}
            placeholder="Max members (optional)"
            value={maxMembers}
            onChange={(e) => setMaxMembers(e.target.value)}
            style={{ maxWidth: 170 }}
          />
          <button className="btn btn-primary" onClick={handleAdd}>
            Add Team Slot
          </button>
        </div>
      )}
      {state.teams.length === 0 ? (
        <div className="empty">No teams added yet.</div>
      ) : (
        state.teams.map((t) => {
          const members = t.members || []
          const expanded = expandedId === t.id
          return (
            <div key={t.id} style={{ marginBottom: 8 }}>
              <div className="team-row" style={{ marginBottom: expanded ? 0 : 8 }}>
                <span
                  className="name"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                    cursor: isAdmin ? 'pointer' : 'default',
                  }}
                  onClick={isAdmin ? () => setExpandedId(expanded ? null : t.id) : undefined}
                >
                  <TeamAvatar team={t} />
                  {t.name}
                  {!t.leaderUsed && !locked && (
                    <span className="team-count-badge" style={{ fontSize: 11, color: 'var(--text-faint)' }}>
                      awaiting leader
                    </span>
                  )}
                  {isAdmin && (
                    <span className="team-count-badge" style={{ fontSize: 11 }}>
                      {members.length}
                      {t.maxMembers ? ` / ${t.maxMembers}` : ''} members
                    </span>
                  )}
                  {isAdmin && t.leaderUsed && (
                    <span className="team-count-badge" style={{ fontSize: 11 }}>
                      leader setup done
                    </span>
                  )}
                </span>
                <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {isAdmin && (
                    <button className="btn btn-ghost btn-small" onClick={() => setExpandedId(expanded ? null : t.id)}>
                      {expanded ? 'Hide' : 'Members'}
                    </button>
                  )}
                  {isAdmin && t.leaderToken && <LeaderLink token={t.leaderToken} />}
                  {isAdmin && (
                    <button className="btn btn-ghost btn-small" onClick={() => onRegenerateLeaderToken(t.id)}>
                      {t.leaderToken ? 'New Link' : 'Generate Link'}
                    </button>
                  )}
                  {isAdmin && !locked && (
                    <button className="btn btn-ghost btn-small" onClick={() => onRenameTeam(t.id)}>
                      Rename
                    </button>
                  )}
                  {isAdmin && !locked && (
                    <button className="btn btn-danger btn-small" onClick={() => onRemoveTeam(t.id)}>
                      Remove
                    </button>
                  )}
                </span>
              </div>
              {isAdmin && expanded && (
                <div className="panel" style={{ background: 'var(--panel-alt)', padding: 12, marginBottom: 8 }}>
                  {members.length === 0 ? (
                    <div className="empty">No members added by the team leader yet.</div>
                  ) : (
                    members.map((m) => (
                      <div key={m.id} className="sub" style={{ padding: '4px 0' }}>
                        {m.realName} <span style={{ color: 'var(--text-faint)' }}>@{m.username}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}