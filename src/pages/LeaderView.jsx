import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase, TOURNAMENT_ID } from '../lib/supabaseClient'
import TeamAvatar from '../components/TeamAvatar'
import SyncStatus from '../components/SyncStatus'

const TOURNAMENT_RULES = [
  'Barangay Manga Residents Only — The tournament is exclusively open to players who live in Barangay Manga.',
  'Honest Registration — Players must provide truthful information during registration and honestly declare that they are residents of Barangay Manga.',
  'One Team Only — Each player may register and play for only one team.',
  'No Outside Players — Players who do not live in Barangay Manga are not allowed to participate.',
  'No Cheating — Hacks, scripts, map hacks, third-party software, exploits, or any other unfair advantage are strictly prohibited.',
  'No Account Sharing — Players must use their own Mobile Legends account.',
  'No Match-Fixing — Intentionally losing, colluding, or manipulating the result of a match is prohibited.',
  'Good Sportsmanship — Respect all players, organizers, referees, and spectators. Toxic behavior, harassment, and threats are not allowed.',
  'Follow Tournament Rules — All players must follow the decisions and instructions of the tournament organizers.',
  'Disqualification — Any player or team found violating the rules may be disqualified from the tournament.',
]

// This page is never signed in — it's a shareable, unguessable-token link.
// Every read and write here goes through the leader_* Postgres functions
// (SECURITY DEFINER, scoped to the one team matching the token), never
// through direct table access, because anon has no direct grant on
// `teams` writes or on `team_members` at all. See schema.sql.
export default function LeaderView() {
  const { token } = useParams()
  const [team, setTeam] = useState(null)
  const [teamLoading, setTeamLoading] = useState(true)
  const [gamesStarted, setGamesStarted] = useState(false)
  const [realName, setRealName] = useState('')
  const [username, setUsername] = useState('')
  const [teamNameDraft, setTeamNameDraft] = useState(null) // null = untouched, fall back to team.name
  const [logoUrlDraft, setLogoUrlDraft] = useState(null) // null = untouched, fall back to team.logoUrl
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [rulesAgreed, setRulesAgreed] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // 'idle' | 'saving' | 'saved' | 'error' | 'offline' — same shape as the
  // admin console's syncStatus (see useTournament.js) so a lost connection
  // here reads as "you're offline", not "the button is broken". This page
  // never signs in, but it still writes (rpc calls below), so it needs the
  // same indicator the admin console has — see SyncStatus.jsx.
  const [syncStatus, setSyncStatus] = useState('idle')

  useEffect(() => {
    function goOnline() {
      setSyncStatus((s) => (s === 'offline' ? 'idle' : s))
    }
    function goOffline() {
      setSyncStatus('offline')
    }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  // "Saved" is a brief confirmation, not a permanent state.
  useEffect(() => {
    if (syncStatus !== 'saved') return
    const t = setTimeout(() => setSyncStatus((s) => (s === 'saved' ? 'idle' : s)), 2000)
    return () => clearTimeout(t)
  }, [syncStatus])

  // Wraps every network call on this page (rpc + storage upload) so a lost
  // connection shows up as an "offline" message instead of the button just
  // sitting there — supabase-js can throw (rather than resolve with
  // {error}) when the connection drops mid-request, which used to leave
  // the submit stuck with no feedback at all. Fails fast when the browser
  // already knows it's offline, same as useTournament's save().
  // `read: true` is for background fetches (loading the team, refetching
  // after a write) — offline/error still surface, but a successful read
  // doesn't flash "Saved" since nothing was actually saved.
  const syncCall = useCallback(async (fn, { read } = {}) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline')
      return {
        data: null,
        error: { message: read ? "You're offline. Reconnect and try again." : "You're offline — nothing was saved. Reconnect and try again." },
      }
    }
    if (!read) setSyncStatus('saving')
    try {
      const result = await fn()
      if (result && result.error) {
        setSyncStatus('error')
      } else if (!read) {
        setSyncStatus('saved')
      } else {
        setSyncStatus((s) => (s === 'offline' || s === 'error' ? 'idle' : s))
      }
      return result
    } catch (err) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine
      setSyncStatus(offline ? 'offline' : 'error')
      return {
        data: null,
        error: {
          message: offline
            ? "You're offline. Reconnect and try again."
            : (err && err.message) || "Couldn't connect — check your connection and try again.",
        },
      }
    }
  }, [])

  // Failing to load is not necessarily "this link doesn't exist" — it might
  // just be a dropped connection, so keep those two cases visually distinct
  // (see the !team screen below) instead of always saying "Link not found".
  const [loadError, setLoadError] = useState('')

  const refetchTeam = useCallback(async () => {
    const { data, error } = await syncCall(() => supabase.rpc('leader_get_team', { p_token: token }), { read: true })
    if (error) {
      setLoadError(error.message)
    } else {
      setLoadError('')
      setTeam(data)
    }
    setTeamLoading(false)
  }, [token, syncCall])

  useEffect(() => {
    refetchTeam()
    // Matches are public-readable, so this is a plain table read, not an
    // RPC. Best-effort only (just gates whether the roster looks locked) —
    // catch so a dropped connection here doesn't surface as an unhandled
    // rejection; refetchTeam above already covers the "am I online" signal.
    supabase
      .from('matches')
      .select('id')
      .eq('tournament_id', TOURNAMENT_ID)
      .eq('started', true)
      .limit(1)
      .then(({ data }) => setGamesStarted(!!(data && data.length)))
      .catch(() => {})
  }, [refetchTeam])

  if (teamLoading) {
    return <div className="loading-screen">Loading…</div>
  }

  if (!team) {
    return (
      <div id="app" style={{ maxWidth: 420, paddingTop: 60 }}>
        <div className="panel">
          {loadError ? (
            <>
              <h2>Couldn't load your team</h2>
              <p className="sub">{loadError}</p>
              <button className="btn btn-primary" onClick={refetchTeam} style={{ marginTop: 12 }}>
                Retry
              </button>
            </>
          ) : (
            <>
              <h2>Link not found</h2>
              <p className="sub">
                This leader link doesn't match any team. Double-check the link your tournament admin sent you, or
                ask them to resend it.
              </p>
            </>
          )}
        </div>
      </div>
    )
  }

  const alreadyUsed = !!team.leaderUsed
  const locked = gamesStarted || alreadyUsed
  const members = team.members || []
  const cap = team.maxMembers || null
  const atCap = cap ? members.length >= cap : false

  async function saveInfo(nextName, nextLogo) {
    const { error } = await syncCall(() =>
      supabase.rpc('leader_update_team_info', {
        p_token: token,
        p_name: nextName,
        p_logo_url: nextLogo,
      })
    )
    if (error) {
      setError(error.message)
      return false
    }
    return true
  }

  async function handleAddMember() {
    if (!rulesAgreed) {
      setError('Please read and agree to the tournament rules before adding members.')
      return
    }
    const rn = realName.trim()
    const un = username.trim()
    if (!rn || !un) {
      setError('Enter both a real name and a username.')
      return
    }
    setError('')
    setSubmitting(true)
    const { error } = await syncCall(() =>
      supabase.rpc('leader_add_member', { p_token: token, p_real_name: rn, p_username: un })
    )
    setSubmitting(false)
    if (error) {
      setError(error.message)
      return
    }
    setRealName('')
    setUsername('')
    refetchTeam()
  }
  async function handleRemoveMember(memberId) {
    setError('')
    setSubmitting(true)
    const { error } = await syncCall(() => supabase.rpc('leader_remove_member', { p_token: token, p_member_id: memberId }))
    setSubmitting(false)
    if (error) {
      setError(error.message)
      return
    }
    refetchTeam()
  }
  async function handleLogoSave() {
    if (logoUrlDraft === null) return
    const name = teamNameDraft === null ? team.name : teamNameDraft.trim() || team.name
    const ok = await saveInfo(name, logoUrlDraft.trim())
    if (ok) refetchTeam()
  }
  async function handleNameSave() {
    if (teamNameDraft === null) return
    const trimmed = teamNameDraft.trim()
    if (!trimmed) return
    const logo = logoUrlDraft === null ? team.logoUrl || '' : logoUrlDraft.trim()
    const ok = await saveInfo(trimmed, logo)
    if (ok) refetchTeam()
  }
  async function handleLogoFile(e) {
    const file = e.target.files && e.target.files[0]
    e.target.value = '' // allow re-selecting the same file later
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file for the logo.')
      return
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Logo image is too large (max 3MB).')
      return
    }
    setError('')
    setUploadingLogo(true)
    const ext = (file.name.split('.').pop() || 'png').toLowerCase()
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const path = `${token}/${unique}.${ext}`
    const { error: uploadError } = await syncCall(() =>
      supabase.storage.from('team-logos').upload(path, file, { cacheControl: '3600' })
    )
    if (uploadError) {
      setError(uploadError.message)
      setUploadingLogo(false)
      return
    }
    const { data: publicData } = supabase.storage.from('team-logos').getPublicUrl(path)
    const publicUrl = publicData?.publicUrl
    setLogoUrlDraft(publicUrl)
    const name = teamNameDraft === null ? team.name : teamNameDraft.trim() || team.name
    const ok = await saveInfo(name, publicUrl)
    setUploadingLogo(false)
    if (ok) refetchTeam()
  }

  async function handleFinish() {
    if (!rulesAgreed) {
      setError('Please read and agree to the tournament rules before finishing setup.')
      return
    }
    const currentName = teamNameDraft === null ? team.name : teamNameDraft.trim()
    if (!currentName) {
      setError('Enter a team name before finishing.')
      return
    }
    if (members.length === 0) {
      if (!confirm('Finish setup with no members added? You can still add them later by contacting your admin.')) {
        return
      }
    }
    if (!confirm("Finish setup? This link is one-time use and won't let you make further edits after this.")) {
      return
    }
    const logo = logoUrlDraft === null ? team.logoUrl || '' : logoUrlDraft.trim()
    setSubmitting(true)
    const ok = await saveInfo(currentName, logo)
    if (!ok) {
      setSubmitting(false)
      return
    }
    const { error } = await syncCall(() => supabase.rpc('leader_finish_setup', { p_token: token }))
    setSubmitting(false)
    if (error) {
      setError(error.message)
      return
    }
    setDone(true)
    refetchTeam()
  }

  if (alreadyUsed || done) {
    return (
      <div id="app" style={{ maxWidth: 460, paddingTop: 60 }}>
        <div className="panel">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <TeamAvatar team={team} />
            {team.name}
          </h2>
          <p className="sub">
            {done
              ? 'Setup complete! This link is now used up and can no longer make edits.'
              : 'This link has already been used to finish setup and can no longer make edits.'}
          </p>
          <div className="team-count-badge" style={{ marginBottom: 14 }}>
            {members.length}
            {cap ? ` / ${cap}` : ''} members
          </div>
          {members.map((m) => (
            <div className="team-row" key={m.id}>
              <span className="name">
                {m.realName} <span className="sub" style={{ display: 'inline' }}>@{m.username}</span>
              </span>
            </div>
          ))}
          <p className="sub" style={{ marginTop: 16 }}>
            Need a change? Contact your tournament admin — they can send a new link. To check your team's status,
            just visit the tournament site as usual.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div id="app" style={{ maxWidth: 520, paddingTop: 60 }}>
      <div className="panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
            <TeamAvatar team={team} />
            {teamNameDraft === null ? team.name : teamNameDraft || team.name}
          </h2>
          <SyncStatus syncStatus={syncStatus} />
        </div>
        <p className="sub">
          You're setting up the roster for <strong>{team.name}</strong>. Add each member's real name and username
          below.{cap ? ` Max ${cap} members.` : ''} This link works once — when you're done, hit "Finish Setup"
          below.
        </p>

        {gamesStarted && (
          <div className="verdict bad" style={{ marginBottom: 14 }}>
            Games have already started, so the roster is locked. You can still view your team below.
          </div>
        )}

        {!locked && (
          <>
            <div
              className="fieldwrap"
              style={{
                background: 'var(--panel-alt)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '14px 16px',
              }}
            >
              <label className="field" style={{ marginBottom: 10 }}>
                Player Eligibility &amp; Rules
              </label>
              <ol
                style={{
                  margin: '0 0 12px',
                  paddingLeft: 18,
                  color: 'var(--text-dim)',
                  fontSize: 13,
                  lineHeight: 1.5,
                  maxHeight: 220,
                  overflowY: 'auto',
                }}
              >
                {TOURNAMENT_RULES.map((rule, i) => (
                  <li key={i} style={{ marginBottom: 6 }}>
                    {rule}
                  </li>
                ))}
              </ol>
              <label
                className={`checkitem${rulesAgreed ? ' checked' : ''}`}
                style={{ width: '100%', boxSizing: 'border-box', alignItems: 'flex-start' }}
              >
                <input
                  type="checkbox"
                  checked={rulesAgreed}
                  onChange={(e) => {
                    setRulesAgreed(e.target.checked)
                    if (e.target.checked) setError('')
                  }}
                  style={{
                    flexShrink: 0,
                    width: 18,
                    height: 18,
                    marginTop: 1,
                    accentColor: 'var(--gold)',
                  }}
                />
                <span>
                  I confirm every player I register lives in Barangay Manga, that the information I provide is
                  truthful, and that I agree to the rules above on behalf of my team.
                </span>
              </label>
            </div>

            <div className="fieldwrap">
              <label className="field">Team name</label>
              <input
                type="text"
                placeholder="e.g. Alpha Wolves"
                maxLength={40}
                value={teamNameDraft === null ? team.name : teamNameDraft}
                onChange={(e) => setTeamNameDraft(e.target.value)}
                onBlur={handleNameSave}
              />
            </div>
            <div className="fieldwrap">
              <label className="field">Team logo</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <TeamAvatar
                  team={{ name: team.name, logoUrl: logoUrlDraft === null ? team.logoUrl : logoUrlDraft }}
                  size={56}
                />
                <label
                  className="btn btn-ghost"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    margin: 0,
                    cursor: uploadingLogo ? 'not-allowed' : 'pointer',
                    opacity: uploadingLogo ? 0.6 : 1,
                  }}
                >
                  {uploadingLogo ? 'Uploading…' : 'Upload image'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFile}
                    disabled={uploadingLogo}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
              <p className="sub" style={{ margin: '8px 0 0' }}>
                Or paste an image URL instead:
              </p>
              <input
                type="text"
                placeholder="https://..."
                maxLength={300}
                value={logoUrlDraft === null ? team.logoUrl || '' : logoUrlDraft}
                onChange={(e) => setLogoUrlDraft(e.target.value)}
                onBlur={handleLogoSave}
                style={{ marginTop: 6 }}
              />
            </div>

            <div className="add-row" style={{ marginTop: 14 }}>
              <input
                type="text"
                placeholder="Real name"
                maxLength={60}
                value={realName}
                onChange={(e) => setRealName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddMember()
                }}
                disabled={atCap || submitting}
              />
              <input
                type="text"
                placeholder="Username"
                maxLength={40}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddMember()
                }}
                disabled={atCap || submitting}
              />
              <button className="btn btn-primary" onClick={handleAddMember} disabled={atCap || !rulesAgreed || submitting}>
                {submitting ? 'Saving…' : 'Add Member'}
              </button>
            </div>
            {!rulesAgreed && (
              <p className="sub" style={{ color: 'var(--gold)' }}>
                Check the box above to agree to the rules before adding members.
              </p>
            )}
            {atCap && (
              <p className="sub" style={{ color: 'var(--red)' }}>
                Member cap reached ({cap}). Remove someone below to add another.
              </p>
            )}
            {error && (
              <div className="verdict bad" style={{ marginTop: 10 }}>
                {error}
              </div>
            )}
          </>
        )}

        <div className="team-count-badge" style={{ margin: '18px 0 10px' }}>
          {members.length}
          {cap ? ` / ${cap}` : ''} members
        </div>
        {members.length === 0 ? (
          <div className="empty">No members added yet.</div>
        ) : (
          members.map((m) => (
            <div className="team-row" key={m.id}>
              <span className="name">
                {m.realName} <span className="sub" style={{ display: 'inline' }}>@{m.username}</span>
              </span>
              {!locked && (
                <button
                  className="btn btn-danger btn-small"
                  onClick={() => handleRemoveMember(m.id)}
                  disabled={submitting}
                >
                  Remove
                </button>
              )}
            </div>
          ))
        )}

        {!locked && (
          <button
            className="btn btn-primary"
            onClick={handleFinish}
            disabled={!rulesAgreed || submitting}
            style={{ width: '100%', marginTop: 20 }}
          >
            {submitting ? 'Saving…' : 'Finish Setup'}
          </button>
        )}
      </div>
    </div>
  )
}