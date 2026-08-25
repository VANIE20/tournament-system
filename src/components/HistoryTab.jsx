import TeamAvatar from './TeamAvatar'
import { usePredictions } from '../hooks/usePredictions'
import { useArchives } from '../hooks/useArchives'
import { getChampion, teamName } from '../lib/tournamentLogic'

function formatMatchDate(match) {
  if (!match.slotDate) return 'Date not set'
  const date = new Date(`${match.slotDate}T${match.slotTime || '00:00'}:00`)
  if (Number.isNaN(date.getTime())) return match.slotDate
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(match.slotTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  })
}

function matchStatus(match) {
  if (match.forfeited) return 'Forfeit'
  if (match.winner) return 'Finished'
  if (match.live) return 'Live'
  if (match.started) return 'In progress'
  return 'Scheduled'
}

export default function HistoryTab({ state, isAdmin, onStartNewTournament }) {
  const champion = getChampion(state)
  const { counts, loaded, myVote } = usePredictions()
  const { archives, loaded: archivesLoaded } = useArchives()

  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const championVotes = champion ? counts[champion.teamId] || 0 : 0
  const championPct = total ? Math.round((championVotes / total) * 100) : 0

  const matches = [...(state.matches || [])].sort((a, b) => {
    const aTime = a.slotDate ? new Date(`${a.slotDate}T${a.slotTime || '00:00'}:00`).getTime() : Infinity
    const bTime = b.slotDate ? new Date(`${b.slotDate}T${b.slotTime || '00:00'}:00`).getTime() : Infinity
    if (aTime !== bTime) return aTime - bTime
    return String(a.roundLabel || '').localeCompare(String(b.roundLabel || ''))
  })

  return (
    <div className="panel">
      <h2>History</h2>
      <p className="sub">Complete tournament results, including every match and its score.</p>

      {!champion ? (
        <div className="empty">No champion yet — the bracket hasn't been decided.</div>
      ) : (
        <>
          <div
            className="team-row"
            style={{
              alignItems: 'center',
              background: 'var(--panel-alt)',
              borderColor: 'var(--green)',
              marginBottom: 12,
            }}
          >
            <span className="name" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <TeamAvatar team={champion.team} />
              {champion.team.name}
              <span className="team-count-badge" style={{ fontSize: 11, color: 'var(--green)' }}>
                🏆 Champion
              </span>
            </span>
            {loaded && (
              <span className="sub">
                {championPct}% predicted{myVote === champion.teamId ? ' · you called it' : ''}
              </span>
            )}
          </div>

          <h3 style={{ margin: '20px 0 8px' }}>Roster</h3>
          {(champion.team.members || []).length === 0 ? (
            <div className="empty">No members were added for this team.</div>
          ) : (
            (champion.team.members || []).map((m) => (
              <div key={m.id} className="sub" style={{ padding: '4px 0' }}>
                {m.realName} <span style={{ color: 'var(--text-faint)' }}>@{m.username}</span>
              </div>
            ))
          )}

          {loaded && (
            <p className="sub" style={{ marginTop: 16 }}>
              {championVotes} of {total} prediction{total === 1 ? '' : 's'} ({championPct}%) picked{' '}
              {champion.team.name} to win.
            </p>
          )}

          {isAdmin && (
            <button className="btn btn-danger btn-small" style={{ marginTop: 16 }} onClick={onStartNewTournament}>
              Archive &amp; Start New Tournament
            </button>
          )}
        </>
      )}

          <h3 style={{ margin: '16px 0 8px' }}>Match History</h3>
          {matches.length === 0 ? (
            <div className="empty">No matches have been created yet.</div>
          ) : (
            <div className="history-matches">
              {matches.map((match, index) => {
                const teamA = state.teams.find((t) => t.id === match.teamA) || null
                const teamB = state.teams.find((t) => t.id === match.teamB) || null
                const finished = !!match.winner
                return (
                  <div key={match.id} className="history-match">
                    <div className="history-match-head">
                      <div>
                        <strong>Match {index + 1}</strong>
                        <span className="sub" style={{ marginLeft: 8 }}>
                          {match.bracket || 'Match'} · {match.roundLabel || 'Round'}
                        </span>
                      </div>
                    </div>

                    <div className="history-match-teams">
                      <div className={`history-team ${finished && match.winner === match.teamA ? 'history-winner' : ''}`}>
                        <TeamAvatar team={teamA} />
                        <span>{teamName(state, match.teamA)}</span>
                      </div>

                      <div className="history-match-center">
                        <span className={`history-status history-status-${matchStatus(match).toLowerCase().replace(/\s+/g, '-')}`}>
                          {matchStatus(match)}
                        </span>
                        <div className="history-scoreline">
                          <strong>{match.scoreA !== null ? match.scoreA : match.forfeited && match.winner === match.teamB ? 'FF' : '—'}</strong>
                          <span className="history-vs">VS</span>
                          <strong>{match.scoreB !== null ? match.scoreB : match.forfeited && match.winner === match.teamA ? 'FF' : '—'}</strong>
                        </div>
                      </div>

                      <div className={`history-team ${finished && match.winner === match.teamB ? 'history-winner' : ''}`}>
                        <span>{teamName(state, match.teamB)}</span>
                        <TeamAvatar team={teamB} />
                      </div>
                    </div>

                    <div className="history-match-meta">
                      <span>{formatMatchDate(match)}</span>
                      <span>{match.winner ? `Winner: ${teamName(state, match.winner)}` : 'Winner: TBD'}</span>
                      {match.streamUrl && (
                        <a href={match.streamUrl} target="_blank" rel="noopener noreferrer">
                          ▶ Stream
                        </a>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}


      <h3 style={{ margin: '24px 0 8px' }}>Past Champions</h3>
      {!archivesLoaded ? (
        <div className="empty">Loading…</div>
      ) : archives.length === 0 ? (
        <div className="empty">No past tournaments yet.</div>
      ) : (
        archives.map((a) => (
          <div key={a.id} className="team-row" style={{ alignItems: 'center', marginBottom: 8 }}>
            <span className="name">
              {a.name}
              <span className="sub" style={{ marginLeft: 8 }}>
                {new Date(a.archivedAt).toLocaleDateString()}
              </span>
            </span>
            <span className="sub">
              {a.championTeamName ? `🏆 ${a.championTeamName}` : 'No champion decided'} · {a.teamCount} teams
            </span>
          </div>
        ))
      )}
    </div>
  )
}