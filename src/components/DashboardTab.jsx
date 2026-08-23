import { useState } from 'react'
import { DAY_NAMES, calcSummary, fmtDateLong, formatLabel } from '../lib/tournamentLogic'

export default function DashboardTab({ state, onSaveConfig, onTogglePlayDay }) {
  const cfg = state.config
  const sum = calcSummary(state)
  const hasMatches = state.matches.length > 0
  const suggestions = state.suggestions || []

  const [form, setForm] = useState({
    name: state.name,
    startDate: cfg.startDate,
    endDate: cfg.endDate,
    format: state.format,
    startTime: cfg.startTime,
    dayEndTime: cfg.dayEndTime,
    bestOf: cfg.bestOf,
    gameMins: cfg.gameMins,
    restMins: cfg.restMins,
  })

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  function handleSave() {
    onSaveConfig({
      name: form.name || state.name,
      startDate: form.startDate || cfg.startDate,
      endDate: form.endDate || cfg.endDate,
      format: form.format,
      startTime: form.startTime || cfg.startTime,
      dayEndTime: form.dayEndTime || cfg.dayEndTime,
      bestOf: parseInt(form.bestOf, 10),
      gameMins: Math.max(5, parseInt(form.gameMins, 10) || cfg.gameMins),
      restMins: Math.max(0, parseInt(form.restMins, 10) || 0),
    })
  }

  return (
    <>
      {suggestions.length > 0 && (
        <div className="panel">
          <h2>
            Suggestions <span className="team-count-badge">{suggestions.length}</span>
          </h2>
          <p className="sub">Feedback submitted by guests via the Suggestions box in the top bar.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {suggestions
              .slice()
              .reverse()
              .map((s) => (
                <div
                  key={s.id}
                  className="sub"
                  style={{ padding: '8px 10px', background: 'var(--panel-alt)', borderRadius: 6 }}
                >
                  {s.text}
                  {s.createdAt && (
                    <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 4 }}>
                      {new Date(s.createdAt).toLocaleString()}
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}
      <div className="panel">
        <h2>Tournament Setup</h2>
        <p className="sub">
          Set the play window and match pacing. The readout below recalculates live. This tab only shows for
          Admin — guests never see it.
        </p>
        {hasMatches && (
          <div className="locked-note">
            Format is locked to <strong>{formatLabel(state.format)}</strong> because a bracket already exists.
            Reset the tournament (Bracket tab) to change format.
          </div>
        )}
        <div className="fieldwrap">
          <label className="field">Tournament name</label>
          <input type="text" value={form.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div className="grid3">
          <div className="fieldwrap">
            <label className="field">First possible match day</label>
            <input type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
          </div>
          <div className="fieldwrap">
            <label className="field">Target finish by</label>
            <input type="date" value={form.endDate} onChange={(e) => set('endDate', e.target.value)} />
          </div>
          <div className="fieldwrap">
            <label className="field">Format</label>
            <select value={form.format} disabled={hasMatches} onChange={(e) => set('format', e.target.value)}>
              <option value="roundrobin">Round Robin</option>
              <option value="single">Single Elimination</option>
              <option value="double">Double Elimination</option>
            </select>
          </div>
        </div>
        <div className="fieldwrap">
          <label className="field">Play days</label>
          <div className="checkrow">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <label key={d} className={`checkitem ${cfg.playDays.includes(d) ? 'checked' : ''}`}>
                <input type="checkbox" checked={cfg.playDays.includes(d)} onChange={() => onTogglePlayDay(d)} />
                {DAY_NAMES[d]}
              </label>
            ))}
          </div>
        </div>
        <div className="grid3">
          <div className="fieldwrap">
            <label className="field">Daily start time</label>
            <input type="time" value={form.startTime} onChange={(e) => set('startTime', e.target.value)} />
          </div>
          <div className="fieldwrap">
            <label className="field">Daily cutoff time</label>
            <input type="time" value={form.dayEndTime} onChange={(e) => set('dayEndTime', e.target.value)} />
          </div>
          <div className="fieldwrap">
            <label className="field">Best of</label>
            <select value={form.bestOf} onChange={(e) => set('bestOf', e.target.value)}>
              <option value="1">Best of 1</option>
              <option value="3">Best of 3</option>
              <option value="5">Best of 5</option>
            </select>
          </div>
        </div>
        <div className="grid2">
          <div className="fieldwrap">
            <label className="field">Max minutes per game</label>
            <input type="number" min="5" value={form.gameMins} onChange={(e) => set('gameMins', e.target.value)} />
          </div>
          <div className="fieldwrap">
            <label className="field">Rest between games/matches (mins)</label>
            <input type="number" min="0" value={form.restMins} onChange={(e) => set('restMins', e.target.value)} />
          </div>
        </div>
        <button className="btn btn-primary" onClick={handleSave}>
          Save Setup
        </button>
      </div>

      <div className="readout">
        <div className="readout-head">
          <div className="live-dot"></div>
          <span>Live Capacity Readout</span>
        </div>
        <div className="readout-grid">
          <div className="stat">
            <div className="num">
              {sum.matchLen}
              <span style={{ fontSize: 14, color: 'var(--text-faint)' }}>m</span>
            </div>
            <div className="lbl">Worst-case match length</div>
          </div>
          <div className="stat">
            <div className="num cyan">{sum.perDay}</div>
            <div className="lbl">Matches per play day</div>
          </div>
          <div className="stat">
            <div className="num">{sum.playDates.length}</div>
            <div className="lbl">Play days before deadline</div>
          </div>
          <div className="stat">
            <div className="num cyan">{sum.totalSlots}</div>
            <div className="lbl">Slots available before deadline</div>
          </div>
        </div>
        <div className="readout-grid" style={{ marginTop: 10, borderTop: '1px solid var(--border-soft)', paddingTop: 10 }}>
          <div className="stat">
            <div className="num" style={{ color: 'var(--green)' }}>
              {sum.maxTeams}
            </div>
            <div className="lbl">Max teams that fit by deadline</div>
          </div>
          <div className="stat">
            <div className="num">{sum.n}</div>
            <div className="lbl">Teams registered now</div>
          </div>
          <div className="stat">
            <div className="num cyan">{sum.n >= 2 ? sum.needed : '—'}</div>
            <div className="lbl">Slots needed ({formatLabel(state.format)})</div>
          </div>
          <div className="stat">
            <div className={`num ${sum.slotDeficit > 0 ? 'red' : ''}`}>{sum.n >= 2 ? sum.slotDeficit : '—'}</div>
            <div className="lbl">Slot shortfall</div>
          </div>
        </div>
        {sum.n >= 2 ? (
          <div className={`verdict ${sum.fits ? 'ok' : 'bad'}`}>
            {sum.totalSlots === 0
              ? '⚠️ There are no usable match slots right now, so nothing can be scheduled. Check: at least one play day is checked, the daily cutoff time is after the daily start time, and the deadline is after the first possible match day.'
              : sum.fits
              ? `✅ With ${sum.n} teams you need ${sum.needed} slot${sum.needed === 1 ? '' : 's'} and have ${sum.totalSlots} available — projected finish is `
              : `⚠️ With ${sum.n} teams you need ${sum.needed} slot${sum.needed === 1 ? '' : 's'} but only ${sum.totalSlots} are available before the deadline (short by ${sum.slotDeficit}). Projected finish is `}
            {sum.totalSlots !== 0 && (
              <>
                <strong style={{ margin: '0 4px' }}>{fmtDateLong(sum.projectedDate)}</strong>
                {sum.fits
                  ? `, inside your ${fmtDateLong(cfg.endDate)} deadline.`
                  : `, past ${fmtDateLong(cfg.endDate)}. Add play days, cut teams to ≤${sum.maxTeams}, switch format, or push the deadline.`}
              </>
            )}
          </div>
        ) : (
          <div className="verdict ok" style={{ background: 'var(--panel-alt)', color: 'var(--text-dim)', borderColor: 'var(--border)' }}>
            Add teams in the Teams tab to see whether your bracket fits the deadline.
          </div>
        )}
      </div>
    </>
  )
}