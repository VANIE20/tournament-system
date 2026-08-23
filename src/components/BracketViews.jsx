import MatchCard from './MatchCard'
import { groupByRound, standings } from '../lib/tournamentLogic'

export function ElimColumns({ grouped, ...matchCardProps }) {
  const labels = Object.keys(grouped)
  return (
    <div className="bracket-scroll">
      <div className="bracket-cols">
        {labels.map((lbl) => (
          <div className="bcol" key={lbl}>
            <div className="colhead">{lbl}</div>
            {grouped[lbl].map((m) => (
              <MatchCard key={m.id} match={m} {...matchCardProps} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function RoundRobinView({ state, ...matchCardProps }) {
  const grouped = groupByRound(state.matches)
  const st = standings(state)
  return (
    <>
      <div className="bracket-section-label">Standings</div>
      <table className="standings-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Team</th>
            <th>W</th>
            <th>L</th>
            <th>Played</th>
          </tr>
        </thead>
        <tbody>
          {st.map((r, i) => (
            <tr key={r.id}>
              <td>{i + 1}</td>
              <td>{r.name}</td>
              <td>{r.w}</td>
              <td>{r.l}</td>
              <td>{r.played}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bracket-section-label">Rounds</div>
      <ElimColumns state={state} grouped={grouped} {...matchCardProps} />
    </>
  )
}

export function DoubleElimView({ state, ...matchCardProps }) {
  const wb = state.matches.filter((m) => m.bracket === 'W')
  const lb = state.matches.filter((m) => m.bracket === 'L')
  const gf = state.matches.find((m) => m.bracket === 'GF')
  return (
    <>
      <div className="bracket-section-label">Winners Bracket</div>
      <ElimColumns state={state} grouped={groupByRound(wb)} {...matchCardProps} />
      <div className="bracket-section-label lb">Losers Bracket</div>
      {lb.length ? (
        <ElimColumns state={state} grouped={groupByRound(lb)} {...matchCardProps} />
      ) : (
        <div className="empty">No losers yet.</div>
      )}
      <div className="bracket-section-label gf">Grand Final</div>
      <div className="bracket-cols" style={{ minWidth: 0 }}>
        <div className="bcol" style={{ minWidth: 210 }}>
          {gf && <MatchCard state={state} match={gf} {...matchCardProps} />}
        </div>
      </div>
    </>
  )
}
