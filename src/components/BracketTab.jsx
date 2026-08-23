import { ElimColumns, RoundRobinView, DoubleElimView } from './BracketViews'
import { formatLabel, groupByRound, tournamentStarted } from '../lib/tournamentLogic'

export default function BracketTab({ state, isAdmin, onGenerateBracket, onResetTournament, ...matchCardProps }) {
  const hasMatches = state.matches.length > 0
  const started = tournamentStarted(state)

  let genBtn = null
  if (isAdmin) {
    if (hasMatches && started) {
      genBtn = (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-ghost" disabled title="Games have started — reset to rebuild">
            Bracket Locked
          </button>
          <button className="btn btn-danger btn-small" onClick={onResetTournament}>
            Reset Tournament
          </button>
        </div>
      )
    } else {
      genBtn = (
        <button className="btn btn-primary" disabled={state.teams.length < 2} onClick={onGenerateBracket}>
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
          ? `Click "Generate Bracket" to build the ${formatLabel(state.format)} matchups.`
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
      {genBtn}
      <div style={{ marginTop: 16 }}>{body}</div>
    </div>
  )
}
