import { useState } from 'react'
import { Link } from 'react-router-dom'
import SyncStatus from './SyncStatus'
import { getDeviceId } from '../lib/deviceId'

function SuggestionBox({ isAdmin, suggestions, onAddSuggestion }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [sendError, setSendError] = useState('')
  const list = suggestions || []

  async function handleSend() {
    const trimmed = text.trim()
    if (!trimmed) return
    setSendError('')
    setSending(true)
    const result = await onAddSuggestion(trimmed)
    setSending(false)
    if (result && result.ok === false) {
      // Keep the text so it isn't lost — same reasoning as the score modal:
      // a dropped connection shouldn't look like a silent no-op.
      setSendError(result.offline ? "You're offline — try again once reconnected." : "Couldn't send — try again.")
      return
    }
    setText('')
    setSent(true)
    setTimeout(() => setSent(false), 1500)
  }

  return (
    <div style={{ position: 'relative' }}>
      <button className="btn btn-ghost btn-small" onClick={() => setOpen((o) => !o)}>
        Suggestions{isAdmin && list.length > 0 ? ` (${list.length})` : ''}
      </button>
      {open && (
        <div
          className="panel"
          style={{
            position: 'absolute',
            top: '110%',
            right: 0,
            width: 260,
            zIndex: 20,
            padding: 12,
          }}
        >
          {isAdmin ? (
            list.length === 0 ? (
              <div className="empty">No suggestions yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
                {list
                  .slice()
                  .reverse()
                  .map((s) => (
                    <div key={s.id} className="sub" style={{ padding: '4px 0', borderBottom: '1px solid var(--border-soft)' }}>
                      {s.text}
                    </div>
                  ))}
              </div>
            )
          ) : (
            <>
              <textarea
                rows={3}
                placeholder="Got an idea to improve this? Let us know…"
                value={text}
                onChange={(e) => setText(e.target.value)}
                style={{ width: '100%', resize: 'vertical' }}
              />
              {sendError && (
                <div className="modal-error" style={{ marginTop: 8 }}>
                  {sendError}
                </div>
              )}
              <button className="btn btn-primary btn-small" style={{ marginTop: 8 }} onClick={handleSend} disabled={sending}>
                {sending ? 'Sending…' : sent ? 'Sent!' : 'Send'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export default function Topbar({ tournamentName, isAdmin, onSignOut, suggestions, onAddSuggestion, syncStatus }) {
  return (
    <div className="topbar">
      <div className="brand">
        <div className="brand-dot"></div>
        <div>
          <h1>Sitio Kilong • YOUTH</h1>
          <span>{tournamentName} · Tournament Console</span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        {isAdmin && <SyncStatus syncStatus={syncStatus} />}
        <SuggestionBox isAdmin={isAdmin} suggestions={suggestions} onAddSuggestion={onAddSuggestion} />
        {isAdmin ? (
          <>
            <div className="role-note">Signed in as Admin.</div>
            <button className="btn btn-ghost btn-small" onClick={onSignOut}>
              Log out
            </button>
          </>
        ) : (
          <>
            <div className="role-note">Guest view — live progress only.</div>
            <div className="role-note" title="Your official device ID.">
              ID: <strong>{getDeviceId()}</strong>
            </div>
            <Link className="btn btn-ghost btn-small" to="/login">
              Admin Login
            </Link>
          </>
        )}
      </div>
    </div>
  )
}