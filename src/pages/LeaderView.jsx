import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase, TOURNAMENT_ID } from '../lib/supabaseClient'
import TeamAvatar from '../components/TeamAvatar'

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

  const refetchTeam = useCallback(async () => {
    const { data, error } = await supabase.rpc('leader_get_team', { p_token: token })
    if (error) {
      setError(error.message)
    } else {
      setTeam(data)
    }
    setTeamLoading(false)
  }, [token])

  useEffect(() => {
    refetchTeam()
    // Matches are public-readable, so this is a plain table read, not an RPC.
    supabase
      .from('matches')
      .select('id')
      .eq('tournament_id', TOURNAMENT_ID)
      .eq('started', true)
      .limit(1)
      .then(({ data }) => setGamesStarted(!!(data && data.length)))
  }, [refetchTeam])

  if (teamLoading) {
    return <div className="loading-screen">Loading…</div>
  }

  if (!team) {
    return (
      <div id="app" style={{ maxWidth: 420, paddingTop: 60 }}>
        <div className="panel">
          <h2>Link not found</h2>
          <p className="sub">
            This leader link doesn't match any team. Double-check the link your tournament admin sent you, or ask
            them to resend it.
          </p>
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
    const { error } = await supabase.rpc('leader_update_team_info', {
      p_token: token,
      p_name: nextName,
      p_logo_url: nextLogo,
    })
    if (error) {
      setError(error.message)
      return false
    }
    return true
  }

  async function handleAddMember() {
    const rn = realName.trim()
    const un = username.trim()
    if (!rn || !un) {
      setError('Enter both a real name and a username.')
      return
    }
    setError('')
    const { error } = await supabase.rpc('leader_add_member', { p_token: token, p_real_name: rn, p_username: un })
    if (error) {
      setError(error.message)
      return
    }
    setRealName('')
    setUsername('')
    refetchTeam()
  }
  async function handleRemoveMember(memberId) {
    const { error } = await supabase.rpc('leader_remove_member', { p_token: token, p_member_id: memberId })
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
  async function handleFinish() {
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
    const ok = await saveInfo(currentName, logo)
    if (!ok) return
    const { error } = await supabase.rpc('leader_finish_setup', { p_token: token })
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
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TeamAvatar team={team} />
          {teamNameDraft === null ? team.name : teamNameDraft || team.name}
        </h2>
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
              <label className="field">Team logo URL (optional)</label>
              <input
                type="text"
                placeholder="https://..."
                maxLength={300}
                value={logoUrlDraft === null ? team.logoUrl || '' : logoUrlDraft}
                onChange={(e) => setLogoUrlDraft(e.target.value)}
                onBlur={handleLogoSave}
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
                disabled={atCap}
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
                disabled={atCap}
              />
              <button className="btn btn-primary" onClick={handleAddMember} disabled={atCap}>
                Add Member
              </button>
            </div>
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
                <button className="btn btn-danger btn-small" onClick={() => handleRemoveMember(m.id)}>
                  Remove
                </button>
              )}
            </div>
          ))
        )}

        {!locked && (
          <button className="btn btn-primary" onClick={handleFinish} style={{ width: '100%', marginTop: 20 }}>
            Finish Setup
          </button>
        )}
      </div>
    </div>
  )
}