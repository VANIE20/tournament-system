import { useEffect, useState } from 'react'
import { ElimColumns, RoundRobinView, DoubleElimView } from './BracketViews'
import TeamAvatar from './TeamAvatar'
import { formatLabel, groupByRound, tournamentStarted, shuffleTeams } from '../lib/tournamentLogic'

function SeedingPanel({ state, onGenerateBracket, hasMatches }) {
  const [order, setOrder] = useState(() => state.teams.map((t) => t.id))
  const [manual, setManual] = useState(false)

  // Keep the local seed order in sync if teams are added/removed while this
  // panel is open (e.g. another admin tab), without discarding a manual
  // reorder the admin already made for teams still present.
  useEffect(() => {
    setOrder((prev) => {
      const stillHere = prev.filter((id) => state.teams.some((t) => t.id === id))
      const missing = state.teams.map((t) => t.id).filter((id) => !stillHere.includes(id))
      return [...stillHere, ...missing]
    })
  }, [state.teams])

  const teamsById = new Map(state.teams.map((t) => [t.id, t]))
  const orderedTeams = order.map((id) => teamsById.get(id)).filter(Boolean)

  function handleShuffle() {
    setOrder(shuffleTeams(state.teams).map((t) => t.id))
  }
  function moveUp(i) {
    if (i === 0) return
    setOrder((prev) => {
      const next = prev.slice()
      ;[next[i - 1], next[i]] = [next[i], next[i - 1]]
      return next
    })
  }
  function moveDown(i) {
    setOrder((prev) => {
      if (i === prev.length - 1) return prev
      const next = prev.slice()
      ;[next[i], next[i + 1]] = [next[i + 1], next[i]]
      return next
    })
  }

  return (
    <div className="panel" style={{ background: 'var(--panel-alt)', marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Seeding</h3>
      <p className="sub">
        Bracket position (seed 1 at top) is decided by this order — shuffle it randomly for a fair draw, or arrange
        it yourself.
      </p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-ghost btn-small" onClick={handleShuffle}>
          Random Shuffle
        </button>
        <button className="btn btn-ghost btn-small" onClick={() => setManual((m) => !m)}>
          {manual ? 'Hide Manual Order' : 'Arrange Manually'}
        </button>
      </div>
      {manual && (
        <div style={{ marginBottom: 14 }}>
          {orderedTeams.map((t, i) => (
            <div className="team-row" key={t.id}>
              <span className="name" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="mono sub" style={{ minWidth: 22 }}>
                  #{i + 1}
                </span>
                <TeamAvatar team={t} />
                {t.name}
              </span>
              <span style={{ display: 'flex', gap: 4 }}>
                <button className="btn btn-ghost btn-small" onClick={() => moveUp(i)} disabled={i === 0}>
                  ↑
                </button>
                <button
                  className="btn btn-ghost btn-small"
                  onClick={() => moveDown(i)}
                  disabled={i === orderedTeams.length - 1}
                >
                  ↓
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
      <button className="btn btn-primary" disabled={state.teams.length < 2} onClick={() => onGenerateBracket(order)}>
        {hasMatches ? 'Regenerate Bracket' : 'Generate Bracket'}
      </button>
    </div>
  )
}

export default function BracketTab({ state, isAdmin, onGenerateBracket, onResetTournament, ...matchCardProps }) {
  const hasMatches = state.matches.length > 0
  const started = tournamentStarted(state)
  const seededFormat = state.format === 'single' || state.format === 'double'

  let genControls = null
  if (isAdmin) {
    if (hasMatches && started) {
      genControls = (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-ghost" disabled title="Games have started — reset to rebuild">
            Bracket Locked
          </button>
          <button className="btn btn-danger btn-small" onClick={onResetTournament}>
            Reset Tournament
          </button>
        </div>
      )
    } else if (seededFormat) {
      genControls = <SeedingPanel state={state} onGenerateBracket={onGenerateBracket} hasMatches={hasMatches} />
    } else {
      genControls = (
        <button
          className="btn btn-primary"
          disabled={state.teams.length < 2}
          onClick={() => onGenerateBracket()}
        >
          {hasMatches ? 'Regenerate Bracket' : 'Generate Bracket'}
        </button>
      )
    }
  }

  let body = null
  if (!hasMatches) {
    body = (
      <div className="empty">
        {state.teams.length < 2
          ? 'Add at least 2 teams first.'
          : isAdmin
          ? `Set the seeding above, then generate the ${formatLabel(state.format)} matchups.`
          : "The bracket hasn't been generated yet."}
      </div>
    )
  } else if (state.format === 'roundrobin') {
    body = <RoundRobinView state={state} isAdmin={isAdmin} {...matchCardProps} />
  } else if (state.format === 'single') {
    body = (
      <ElimColumns
        state={state}
        grouped={groupByRound(state.matches.filter((m) => m.bracket === 'W'))}
        isAdmin={isAdmin}
        {...matchCardProps}
      />
    )
  } else {
    body = <DoubleElimView state={state} isAdmin={isAdmin} {...matchCardProps} />
  }

  return (
    <div className="panel">
      <h2>Bracket — {formatLabel(state.format)}</h2>
      <p className="sub">
        {isAdmin
          ? hasMatches && started
            ? 'A result has been entered, so the bracket structure is locked to prevent overwriting live progress.'
            : 'Click a match to enter a score. Winners advance automatically.'
          : 'Live scores and matchups.'}
      </p>
      {genControls}
      <div style={{ marginTop: 16 }}>{body}</div>
    </div>
  )
}