import { useState } from 'react'
import {
  DAY_NAMES,
  calcSummary,
  fmtDateLong,
  fmtTime12,
  isByeMatch,
  planCapacity,
  teamName,
} from '../lib/tournamentLogic'

function genRowId() {
  return 'r' + Math.random().toString(36).slice(2, 9)
}

// Admin-only editor for the weekly/manual plan: a list of
// { date, count } rows, e.g. "Aug 30 - 2 matches". Kept local until Save —
// mirrors the pattern used by DashboardTab's config form.
function PlanEditor({ state, onSaveWeeklyPlan, onAutoFillSchedule }) {
  const savedPlan = state.config.weeklyPlan || []
  const sum = calcSummary(state)
  const [rows, setRows] = useState(() =>
    savedPlan.length ? savedPlan.map((r) => ({ id: genRowId(), date: r.date, count: r.count })) : [{ id: genRowId(), date: '', count: 2 }]
  )

  function updateRow(id, field, value) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
  }
  function addRow() {
    setRows((rs) => [...rs, { id: genRowId(), date: '', count: 2 }])
  }
  function removeRow(id) {
    setRows((rs) => rs.filter((r) => r.id !== id))
  }
  function handleSave() {
    const plan = rows
      .filter((r) => r.date)
      .map((r) => ({ date: r.date, count: Math.max(0, parseInt(r.count, 10) || 0) }))
    onSaveWeeklyPlan(plan)
  }
  function handleClear() {
    setRows([{ id: genRowId(), date: '', count: 2 }])
    onSaveWeeklyPlan([])
  }

  const cap = planCapacity(rows)
  const needed = sum.n >= 2 ? sum.needed : null

  return (
    <div className="panel">
      <h2>Match Plan</h2>
      <p className="sub">
        Lay out exactly which dates get how many matches — e.g. Week 1 gets 2, Week 2 gets 3. Matches fill these
        slots in bracket order; anything past the plan's total is left unscheduled until you add more rows. This
        stays in effect (even across bracket rebuilds) until you clear it or use "Auto-fill" below instead.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        {rows.map((r) => (
          <div key={r.id} className="add-row" style={{ marginBottom: 0 }}>
            <input type="date" value={r.date} onChange={(e) => updateRow(r.id, 'date', e.target.value)} style={{ maxWidth: 170 }} />
            <input
              type="number"
              min={0}
              value={r.count}
              onChange={(e) => updateRow(r.id, 'count', e.target.value)}
              style={{ maxWidth: 130 }}
              placeholder="Matches"
            />
            <button className="btn btn-ghost btn-small" onClick={() => removeRow(r.id)} disabled={rows.length === 1}>
              Remove
            </button>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-ghost btn-small" onClick={addRow}>
          + Add date
        </button>
        <button className="btn btn-primary" onClick={handleSave}>
          Save &amp; Generate Schedule
        </button>
        <button className="btn btn-ghost btn-small" onClick={onAutoFillSchedule}>
          Use Automatic Fill Instead
        </button>
        {savedPlan.length > 0 && (
          <button className="btn btn-ghost btn-small" onClick={handleClear}>
            Clear Plan
          </button>
        )}
      </div>
      <p className="sub" style={{ marginTop: 10, marginBottom: 0 }}>
        Plan capacity: <strong>{cap}</strong> match{cap === 1 ? '' : 'es'}
        {needed !== null && (
          <>
            {' '}
            of <strong>{needed}</strong> needed for {state.teams.length} teams
            {cap < needed && <span style={{ color: 'var(--red, #e05555)' }}> — add more rows to fit them all</span>}
          </>
        )}
        .
      </p>
    </div>
  )
}

// Inline "edit this one match" row — lets the admin override a single
// match's date/time without touching the plan or anything else.
function MatchSlotEditor({ match, onEditMatchSlot, onDone }) {
  const [date, setDate] = useState(match.slotDate || '')
  const [time, setTime] = useState(match.slotTime || '17:00')
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ padding: '2px 6px', fontSize: 12 }} />
      <input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={{ padding: '2px 6px', fontSize: 12 }} />
      <button
        className="btn btn-ghost btn-small"
        onClick={() => {
          onEditMatchSlot(match.id, date, time)
          onDone()
        }}
      >
        Save
      </button>
      <button className="btn btn-ghost btn-small" onClick={onDone}>
        Cancel
      </button>
    </span>
  )
}

export default function ScheduleTab({ state, isAdmin, onAutoFillSchedule, onSaveWeeklyPlan, onEditMatchSlot }) {
  const [editingId, setEditingId] = useState(null)

  if (state.matches.length === 0) {
    return (
      <>
        {isAdmin && <PlanEditor state={state} onSaveWeeklyPlan={onSaveWeeklyPlan} onAutoFillSchedule={onAutoFillSchedule} />}
        <div className="panel">
          <h2>Schedule</h2>
          <div className="empty">
            {isAdmin
              ? 'Set your match plan above (optional), then generate the bracket — the schedule fills in automatically once matches exist.'
              : 'Generate the bracket first — the schedule fills in automatically once matches exist.'}
          </div>
        </div>
      </>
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
  const usingPlan = (state.config.weeklyPlan || []).length > 0

  return (
    <>
      {isAdmin && <PlanEditor state={state} onSaveWeeklyPlan={onSaveWeeklyPlan} onAutoFillSchedule={onAutoFillSchedule} />}
      <div className="panel">
        <h2>Schedule</h2>
        <p className="sub">
          {usingPlan
            ? 'Following your saved match plan above.'
            : `Auto-assigned in ${state.config.gameMins}-min game / ${state.config.restMins}-min rest slots, ${DAY_NAMES.filter(
                (_, i) => state.config.playDays.includes(i)
              ).join(' & ')} only, starting ${fmtTime12(state.config.startTime)}.`}
          {isAdmin && ' Click "Edit" on any match to move just that one match by hand.'}
        </p>
        {dates.map((d) => (
          <div className="day-block" key={d}>
            <div className="day-title">{fmtDateLong(d)}</div>
            {byDate[d]
              .sort((a, b) => a.slotTime.localeCompare(b.slotTime))
              .map((m) => (
                <div className="slot-row" key={m.id}>
                  {editingId === m.id ? (
                    <MatchSlotEditor match={m} onEditMatchSlot={onEditMatchSlot} onDone={() => setEditingId(null)} />
                  ) : (
                    <>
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
                      {isAdmin && !m.winner && (
                        <button className="btn btn-ghost btn-small" style={{ marginLeft: 'auto' }} onClick={() => setEditingId(m.id)}>
                          Edit
                        </button>
                      )}
                    </>
                  )}
                </div>
              ))}
          </div>
        ))}
        {unscheduled > 0 && (
          <div className="verdict bad">
            ⚠️ {unscheduled} match{unscheduled > 1 ? 'es' : ''} couldn't fit
            {usingPlan ? " into the plan's dates" : ' before the deadline'} — {usingPlan ? 'add more rows to the plan above' : 'extend the end date, add play days, or reduce teams'}, or place{' '}
            {unscheduled > 1 ? 'them' : 'it'} manually.
          </div>
        )}
      </div>
    </>
  )
}