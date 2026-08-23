import { shortName, teamName } from '../lib/tournamentLogic'

export default function AdminMatchControls({ state, match, onToggleLive, onForfeit, onClearScore, onStreamUrlChange }) {
  if (match.winner) {
    return (
      <div className="mcard-admin">
        <button className="btn btn-ghost btn-small" onClick={() => onClearScore(match.id)}>
          Clear result
        </button>
      </div>
    )
  }
  return (
    <div className="mcard-admin">
      <button className="btn btn-ghost btn-small" onClick={() => onToggleLive(match.id)}>
        {match.live ? 'End live' : 'Go live'}
      </button>
      <button
        className="btn btn-danger btn-small"
        title={`Forfeit ${teamName(state, match.teamA)}`}
        onClick={() => onForfeit(match, 'A')}
      >
        FF {shortName(state, match.teamA)}
      </button>
      <button
        className="btn btn-danger btn-small"
        title={`Forfeit ${teamName(state, match.teamB)}`}
        onClick={() => onForfeit(match, 'B')}
      >
        FF {shortName(state, match.teamB)}
      </button>
      <input
        type="text"
        className="stream-input"
        placeholder="Stream URL (optional)"
        defaultValue={match.streamUrl || ''}
        onBlur={(e) => onStreamUrlChange(match.id, e.target.value.trim())}
      />
    </div>
  )
}
