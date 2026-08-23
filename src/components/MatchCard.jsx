import TeamAvatar from './TeamAvatar'
import AdminMatchControls from './AdminMatchControls'
import { teamName } from '../lib/tournamentLogic'

function teamById(state, id) {
  return state.teams.find((t) => t.id === id) || null
}

export default function MatchCard({ state, match, isAdmin, onOpenScore, ...adminHandlers }) {
  const bothKnown = match.teamA !== null && match.teamB !== null
  const clickable = isAdmin && bothKnown && !match.winner

  return (
    <div className={`match-card ${match.live ? 'is-live' : ''} ${clickable ? 'clickable' : ''}`}>
      <div
        className={`mslot ${match.winner === match.teamA ? 'winner' : ''}`}
        style={clickable ? { cursor: 'pointer' } : undefined}
        onClick={clickable ? () => onOpenScore(match.id) : undefined}
      >
        <TeamAvatar team={teamById(state, match.teamA)} />
        <span className="tname">{teamName(state, match.teamA)}</span>
        <span className="score">
          {match.scoreA !== null ? match.scoreA : match.forfeited && match.winner === match.teamB ? 'FF' : ''}
        </span>
      </div>
      <div
        className={`mslot ${match.winner === match.teamB ? 'winner' : ''}`}
        style={clickable ? { cursor: 'pointer' } : undefined}
        onClick={clickable ? () => onOpenScore(match.id) : undefined}
      >
        <TeamAvatar team={teamById(state, match.teamB)} />
        <span className="tname">{teamName(state, match.teamB)}</span>
        <span className="score">
          {match.scoreB !== null ? match.scoreB : match.forfeited && match.winner === match.teamA ? 'FF' : ''}
        </span>
      </div>
      {match.live && (
        <div className="live-tag">
          <span className="live-dot"></span>Live
        </div>
      )}
      {!isAdmin && match.streamUrl && (
        <a className="stream-link" href={match.streamUrl} target="_blank" rel="noopener noreferrer">
          ▶ Watch stream
        </a>
      )}
      {isAdmin && bothKnown && <AdminMatchControls state={state} match={match} {...adminHandlers} />}
    </div>
  )
}
