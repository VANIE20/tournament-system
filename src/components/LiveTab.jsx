import TeamAvatar from './TeamAvatar'
import AdminMatchControls from './AdminMatchControls'
import { fmtDateLong, fmtTime12, liveMatches, teamName, upNextMatches } from '../lib/tournamentLogic'

function teamById(state, id) {
  return state.teams.find((t) => t.id === id) || null
}

function LiveCard({ state, match, isAdmin, ...adminHandlers }) {
  return (
    <>
      <div className="now-next-card">
        <div className="now-next-teams">
          <div className="now-next-team">
            <TeamAvatar team={teamById(state, match.teamA)} size={28} />
            <span className="name">{teamName(state, match.teamA)}</span>
          </div>
          <div className="now-next-divider">
            <span>vs</span>
          </div>
          <div className="now-next-team">
            <TeamAvatar team={teamById(state, match.teamB)} size={28} />
            <span className="name">{teamName(state, match.teamB)}</span>
          </div>
        </div>
        <div className="now-next-meta">
          <span className="slot-tag">{match.roundLabel}</span>
          {match.live && (
            <span className="slot-tag" style={{ color: 'var(--green)', borderColor: 'var(--green)' }}>
              LIVE
            </span>
          )}
          {match.slotDate && (
            <span className="now-next-datetime">
              {fmtDateLong(match.slotDate)} · {fmtTime12(match.slotTime)}
            </span>
          )}
        </div>
      </div>
      {!isAdmin && match.streamUrl && (
        <a className="stream-link" href={match.streamUrl} target="_blank" rel="noopener noreferrer">
          ▶ Watch stream
        </a>
      )}
      {isAdmin && <AdminMatchControls state={state} match={match} {...adminHandlers} />}
    </>
  )
}

export default function LiveTab({ state, isAdmin, ...adminHandlers }) {
  const live = liveMatches(state)
  const next = upNextMatches(state, 6)
  return (
    <>
      <div className="panel">
        <h2>Now Playing</h2>
        <p className="sub">
          {isAdmin ? 'Mark a match live so guests see it here as it happens.' : 'Matches currently underway.'}
        </p>
        {live.length ? (
          <div className="now-next-wrap">
            {live.map((m) => (
              <LiveCard key={m.id} state={state} match={m} isAdmin={isAdmin} {...adminHandlers} />
            ))}
          </div>
        ) : (
          <div className="empty">Nothing marked live right now.</div>
        )}
      </div>
      <div className="panel">
        <h2>Up Next</h2>
        <p className="sub">Next matches in schedule order.</p>
        {next.length ? (
          <div className="now-next-wrap">
            {next.map((m) => (
              <LiveCard key={m.id} state={state} match={m} isAdmin={isAdmin} {...adminHandlers} />
            ))}
          </div>
        ) : (
          <div className="empty">Nothing queued.</div>
        )}
      </div>
    </>
  )
}