import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

const MAX_LOGIN_ATTEMPTS = 5
const LOCKOUT_MS = 30 * 1000
const LOGIN_GUARD_KEY = 'admin_login_guard'

function readLoginGuard() {
  try {
    const raw = localStorage.getItem(LOGIN_GUARD_KEY)
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 }

    const parsed = JSON.parse(raw)
    const failedAttempts = Number(parsed.failedAttempts) || 0
    const lockedUntil = Number(parsed.lockedUntil) || 0

    // Expired lockout: start fresh.
    if (lockedUntil > 0 && lockedUntil <= Date.now()) {
      const fresh = { failedAttempts: 0, lockedUntil: 0 }
      localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(fresh))
      return fresh
    }

    return { failedAttempts, lockedUntil }
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 }
  }
}

function writeLoginGuard(guard) {
  localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(guard))
}

export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [lockedUntil, setLockedUntil] = useState(() => readLoginGuard().lockedUntil)
  const [remainingSeconds, setRemainingSeconds] = useState(() => {
    const locked = readLoginGuard().lockedUntil
    return Math.max(0, Math.ceil((locked - Date.now()) / 1000))
  })

  useEffect(() => {
    const timer = window.setInterval(() => {
      const guard = readLoginGuard()
      setLockedUntil(guard.lockedUntil)

      if (guard.lockedUntil > Date.now()) {
        setRemainingSeconds(Math.ceil((guard.lockedUntil - Date.now()) / 1000))
      } else {
        setRemainingSeconds(0)
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [])

  const isLocked = lockedUntil > Date.now()

  async function handleSubmit(e) {
    e.preventDefault()

    if (isLocked) {
      setError(`Too many failed login attempts. Please wait ${remainingSeconds} seconds.`)
      return
    }

    setError('')
    setSubmitting(true)

    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })

    setSubmitting(false)

    if (authError) {
      const guard = readLoginGuard()
      const failedAttempts = guard.failedAttempts + 1

      if (failedAttempts >= MAX_LOGIN_ATTEMPTS) {
        const newLockedUntil = Date.now() + LOCKOUT_MS
        const newGuard = { failedAttempts: 0, lockedUntil: newLockedUntil }
        writeLoginGuard(newGuard)
        setLockedUntil(newLockedUntil)
        setRemainingSeconds(Math.ceil(LOCKOUT_MS / 1000))
        setError('5 failed login attempts. Admin login is locked for 30 seconds.')
      } else {
        writeLoginGuard({ failedAttempts, lockedUntil: 0 })
        const attemptsLeft = MAX_LOGIN_ATTEMPTS - failedAttempts
        setError(`${authError.message} ${attemptsLeft} login attempt${attemptsLeft === 1 ? '' : 's'} remaining.`)
      }
      return
    }

    // Successful login clears the failed-attempt counter and any lockout state.
    writeLoginGuard({ failedAttempts: 0, lockedUntil: 0 })
    setLockedUntil(0)
    setRemainingSeconds(0)
    navigate('/')
  }

  return (
    <div id="app" style={{ maxWidth: 380, paddingTop: 60 }}>
      <div className="panel">
        <h2>Admin Login</h2>
        <p className="sub">Sign in to manage this tournament. Everyone else sees the guest view.</p>
        <form onSubmit={handleSubmit}>
          <div className="fieldwrap">
            <label className="field">Email</label>
            <input
              type="text"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={isLocked || submitting}
            />
          </div>
          <div className="fieldwrap">
            <label className="field">Password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={isLocked || submitting}
            />
          </div>
          {error && (
            <div className={`verdict ${isLocked ? 'bad' : 'bad'}`} style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}
          {isLocked && (
            <div className="locked-note" style={{ marginBottom: 14 }}>
              Login is temporarily locked. Try again in <strong>{remainingSeconds}s</strong>.
            </div>
          )}
          <button className="btn btn-primary" type="submit" disabled={submitting || isLocked} style={{ width: '100%' }}>
            {isLocked ? `Try Again in ${remainingSeconds}s` : submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  )
}