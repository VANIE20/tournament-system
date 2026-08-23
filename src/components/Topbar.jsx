import { useState } from 'react'
import { Link } from 'react-router-dom'

function SuggestionBox({ isAdmin, suggestions, onAddSuggestion }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const list = suggestions || []

  function handleSend() {
    const trimmed = text.trim()
    if (!trimmed) return
    onAddSuggestion(trimmed)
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
              <button className="btn btn-primary btn-small" style={{ marginTop: 8 }} onClick={handleSend}>
                {sent ? 'Sent!' : 'Send'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export default function Topbar({ tournamentName, isAdmin, onSignOut, suggestions, onAddSuggestion }) {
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
            <Link className="btn btn-ghost btn-small" to="/login">
              Admin Login
            </Link>
          </>
        )}
      </div>
    </div>
  )
}