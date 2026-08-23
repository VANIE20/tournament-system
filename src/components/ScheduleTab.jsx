import { DAY_NAMES, fmtDateLong, fmtTime12, isByeMatch, teamName } from '../lib/tournamentLogic'

export default function ScheduleTab({ state }) {
  if (state.matches.length === 0) {
    return (
      <div className="panel">
        <h2>Schedule</h2>
        <div className="empty">Generate the bracket first — the schedule fills in automatically once matches exist.</div>
      </div>
    )
  }

  const byDate = {}
  let unscheduled = 0
  state.matches
    .filter((m) => !isByeMatch(m))
    .forEach((m) => {
      if (!m.slotDate) {
        unscheduled++
        return
      }
      ;(byDate[m.slotDate] = byDate[m.slotDate] || []).push(m)
    })
  const dates = Object.keys(byDate).sort()

  return (
    <div className="panel">
      <h2>Schedule</h2>
      <p className="sub">
        Auto-assigned in {state.config.gameMins}-min game / {state.config.restMins}-min rest slots,{' '}
        {DAY_NAMES.filter((_, i) => state.config.playDays.includes(i)).join(' & ')} only, starting{' '}
        {fmtTime12(state.config.startTime)}.
      </p>
      {dates.map((d) => (
        <div className="day-block" key={d}>
          <div className="day-title">{fmtDateLong(d)}</div>
          {byDate[d]
            .sort((a, b) => a.slotTime.localeCompare(b.slotTime))
            .map((m) => (
              <div className="slot-row" key={m.id}>
                <span className="slot-time">{fmtTime12(m.slotTime)}</span>
                <span className="slot-teams">
                  {teamName(state, m.teamA)} <span style={{ color: 'var(--text-faint)' }}>vs</span>{' '}
                  {teamName(state, m.teamB)}
                </span>
                <span className="slot-tag">{m.roundLabel}</span>
                {m.winner && (
                  <span className="slot-tag" style={{ color: 'var(--green)', borderColor: 'var(--green)' }}>
                    {m.forfeited ? `FF · ${teamName(state, m.winner)} win` : `Final: ${m.scoreA}–${m.scoreB}`}
                  </span>
                )}
                {m.streamUrl && (
                  <a className="stream-link" style={{ margin: 0 }} href={m.streamUrl} target="_blank" rel="noopener noreferrer">
                    ▶
                  </a>
                )}
              </div>
            ))}
        </div>
      ))}
      {unscheduled > 0 && (
        <div className="verdict bad">
          ⚠️ {unscheduled} match{unscheduled > 1 ? 'es' : ''} couldn't fit before the deadline — extend the end date,
          add play days, or reduce teams.
        </div>
      )}
    </div>
  )
}
