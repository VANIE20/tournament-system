import { Link } from 'react-router-dom'

export default function Topbar({ tournamentName, isAdmin, onSignOut }) {
  return (
    <div className="topbar">
      <div className="brand">
        <div className="brand-dot"></div>
        <div>
          <h1>Bracket Ops</h1>
          <span>{tournamentName} · Tournament Console</span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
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
