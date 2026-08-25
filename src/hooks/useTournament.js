import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, TOURNAMENT_ID } from '../lib/supabaseClient'
import { cloneState, defaultState, getChampion, buildArchiveSnapshot } from '../lib/tournamentLogic'

// Admin (authenticated) can read leader_token; anon must never receive it —
// see the "Public read teams" RLS note in schema.sql. Selecting an explicit
// column list (instead of '*') is what actually enforces that on the wire.
const PUBLIC_TEAM_COLUMNS = 'id, tournament_id, name, logo_url, max_members, leader_used, created_at'
const ADMIN_TEAM_COLUMNS = PUBLIC_TEAM_COLUMNS + ', leader_token'

function rowsToTeams(rows, membersByTeam) {
  return (rows || []).map((r) => ({
    id: r.id,
    name: r.name,
    logoUrl: r.logo_url || '',
    maxMembers: r.max_members,
    leaderToken: 'leader_token' in r ? r.leader_token : null,
    leaderUsed: r.leader_used,
    members: (membersByTeam && membersByTeam[r.id]) || [],
  }))
}
function rowsToMatches(rows) {
  return (rows || []).map((r) => ({
    id: r.id,
    bracket: r.bracket,
    roundLabel: r.round_label,
    teamA: r.team_a,
    teamB: r.team_b,
    scoreA: r.score_a,
    scoreB: r.score_b,
    winner: r.winner,
    winnerTo: r.winner_to_id ? { id: r.winner_to_id, slot: r.winner_to_slot } : null,
    loserTo: r.loser_to_id ? { id: r.loser_to_id, slot: r.loser_to_slot } : null,
    slotDate: r.slot_date,
    slotTime: r.slot_time,
    streamUrl: r.stream_url || '',
    live: r.live,
    forfeited: r.forfeited,
    started: r.started,
  }))
}
function teamToRow(t) {
  return {
    id: t.id,
    tournament_id: TOURNAMENT_ID,
    name: t.name,
    logo_url: t.logoUrl || '',
    max_members: t.maxMembers ?? null,
    leader_token: t.leaderToken ?? null,
    leader_used: !!t.leaderUsed,
  }
}
function matchToRow(m) {
  return {
    id: m.id,
    tournament_id: TOURNAMENT_ID,
    bracket: m.bracket,
    round_label: m.roundLabel,
    team_a: m.teamA,
    team_b: m.teamB,
    score_a: m.scoreA,
    score_b: m.scoreB,
    winner: m.winner,
    winner_to_id: m.winnerTo ? m.winnerTo.id : null,
    winner_to_slot: m.winnerTo ? m.winnerTo.slot : null,
    loser_to_id: m.loserTo ? m.loserTo.id : null,
    loser_to_slot: m.loserTo ? m.loserTo.slot : null,
    slot_date: m.slotDate,
    slot_time: m.slotTime,
    stream_url: m.streamUrl || '',
    live: !!m.live,
    forfeited: !!m.forfeited,
    started: !!m.started,
  }
}

// Mirrors the old single-blob hook's public shape ({state, loaded, update})
// but now reads/writes the normalized tables from schema.sql. `isAdmin`
// controls both which columns get requested (never leader_token for a
// guest) and whether writes are even attempted (RLS blocks anon writes on
// tournaments/teams/matches outright — team rosters only ever change
// through the leader_* RPCs called from LeaderView, not through here).
export function useTournament(isAdmin) {
  const [state, setState] = useState(defaultState)
  const [loaded, setLoaded] = useState(false)
  // 'idle' | 'saving' | 'saved' | 'error' | 'offline' — drives the connection
  // indicator in the UI so a lost connection reads as "offline", not "broken".
  const [syncStatus, setSyncStatus] = useState('idle')
  const [isOnline, setIsOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)

  useEffect(() => {
    function goOnline() {
      setIsOnline(true)
      setSyncStatus((s) => (s === 'offline' ? 'idle' : s))
    }
    function goOffline() {
      setIsOnline(false)
      setSyncStatus('offline')
    }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  const loadAll = useCallback(async () => {
    const teamCols = isAdmin ? ADMIN_TEAM_COLUMNS : PUBLIC_TEAM_COLUMNS
    const [tRes, teamsRes, matchesRes] = await Promise.all([
      supabase.from('tournaments').select('*').eq('id', TOURNAMENT_ID).maybeSingle(),
      supabase.from('teams').select(teamCols).eq('tournament_id', TOURNAMENT_ID).order('created_at'),
      supabase.from('matches').select('*').eq('tournament_id', TOURNAMENT_ID),
    ])
    if (tRes.error) console.error('Failed to load tournament', tRes.error)
    if (teamsRes.error) console.error('Failed to load teams', teamsRes.error)
    if (matchesRes.error) console.error('Failed to load matches', matchesRes.error)

    const membersByTeam = {}
    if (teamsRes.data && teamsRes.data.length) {
      const ids = teamsRes.data.map((t) => t.id)
      const { data: memberRows, error: memErr } = await supabase.from('team_members').select('*').in('team_id', ids)
      if (memErr) console.error('Failed to load team members', memErr)
      ;(memberRows || []).forEach((m) => {
        if (!membersByTeam[m.team_id]) membersByTeam[m.team_id] = []
        membersByTeam[m.team_id].push({ id: m.id, realName: m.real_name, username: m.username })
      })
    }

    let suggestions = []
    if (isAdmin) {
      const { data: sugRows, error: sugErr } = await supabase
        .from('suggestions')
        .select('*')
        .eq('tournament_id', TOURNAMENT_ID)
        .order('created_at')
      if (sugErr) console.error('Failed to load suggestions', sugErr)
      suggestions = (sugRows || []).map((s) => ({ id: s.id, text: s.text, createdAt: s.created_at }))
    }

    const base = defaultState()
    const t = tRes.data
    // No tournaments row yet (first-ever load): admin creates it lazily on
    // the first `update()`; guests just see sane defaults until then.
    setState({
      name: t ? t.name : base.name,
      format: t ? t.format : base.format,
      config: t ? { ...base.config, ...t.config } : base.config,
      bracketMeta: t ? t.bracket_meta : base.bracketMeta,
      championTeamId: t ? t.champion_team_id : base.championTeamId,
      teams: rowsToTeams(teamsRes.data, membersByTeam),
      matches: rowsToMatches(matchesRes.data),
      suggestions,
    })
    setLoaded(true)
  }, [isAdmin])

  useEffect(() => {
    setLoaded(false)
    loadAll()
  }, [loadAll])

  // Realtime. Admin subscribes directly to every table it can read,
  // including `teams` (safe — admin already receives leader_token via the
  // normal select). Guests deliberately do NOT subscribe to raw `teams`
  // changes: Realtime's postgres_changes payloads are not guaranteed to
  // respect the column-level GRANT that hides leader_token from anon, so
  // subscribing anon to that table risks leaking it over the wire. Instead
  // guests get a full (column-safe) reload on tournaments/matches changes
  // plus a light poll, which covers team renames/adds within ~15s.
  // "Saved" is a brief confirmation, not a permanent state — fade it back
  // to idle so the indicator doesn't just sit there forever.
  useEffect(() => {
    if (syncStatus !== 'saved') return
    const t = setTimeout(() => setSyncStatus((s) => (s === 'saved' ? 'idle' : s)), 2000)
    return () => clearTimeout(t)
  }, [syncStatus])

  useEffect(() => {
    const channel = supabase.channel('tournament_sync_' + (isAdmin ? 'admin' : 'guest'))
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'tournaments', filter: `id=eq.${TOURNAMENT_ID}` },
      () => loadAll()
    )
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'matches', filter: `tournament_id=eq.${TOURNAMENT_ID}` },
      () => loadAll()
    )
    if (isAdmin) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'teams', filter: `tournament_id=eq.${TOURNAMENT_ID}` },
        () => loadAll()
      )
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'team_members' }, () => loadAll())
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'suggestions', filter: `tournament_id=eq.${TOURNAMENT_ID}` },
        () => loadAll()
      )
    }
    channel.subscribe()

    let pollId = null
    if (!isAdmin) {
      pollId = setInterval(loadAll, 15000)
    }
    return () => {
      supabase.removeChannel(channel)
      if (pollId) clearInterval(pollId)
    }
  }, [isAdmin, loadAll])

  // `update(draft => { ...mutate draft... })` — same call shape as before.
  // Diffs prev vs. next team/match ids so removed rows get deleted, then
  // upserts whatever remains. No-op (besides local state) for non-admins,
  // since RLS blocks anon writes to these tables outright.
  const save = useCallback(
    async (prevState, nextState) => {
      if (!isAdmin) return { ok: true }

      // Fail fast and clearly when the browser already knows it's offline —
      // no point letting fetch time out first.
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline')
        return { ok: false, offline: true, error: 'No internet connection.' }
      }

      setSyncStatus('saving')
      const errors = []

      try {
        // Champion is derived from match results (see getChampion), but we
        // persist it too so it survives as a durable record on the
        // tournaments row itself (queryable/history-friendly) rather than
        // only ever existing as a client-side computation.
        const champion = getChampion(nextState)
        const { error: tErr } = await supabase.from('tournaments').upsert({
          id: TOURNAMENT_ID,
          name: nextState.name,
          format: nextState.format,
          config: nextState.config,
          bracket_meta: nextState.bracketMeta,
          champion_team_id: champion ? champion.teamId : null,
          updated_at: new Date().toISOString(),
        })
        if (tErr) errors.push(tErr)

        const prevTeamIds = new Set(prevState.teams.map((t) => t.id))
        const nextTeamIds = new Set(nextState.teams.map((t) => t.id))
        const removedTeamIds = [...prevTeamIds].filter((id) => !nextTeamIds.has(id))
        if (removedTeamIds.length) {
          const { error } = await supabase.from('teams').delete().in('id', removedTeamIds)
          if (error) errors.push(error)
        }
        if (nextState.teams.length) {
          const { error } = await supabase.from('teams').upsert(nextState.teams.map(teamToRow))
          if (error) errors.push(error)
        }

        const prevMatchIds = new Set(prevState.matches.map((m) => m.id))
        const nextMatchIds = new Set(nextState.matches.map((m) => m.id))
        const removedMatchIds = [...prevMatchIds].filter((id) => !nextMatchIds.has(id))
        if (removedMatchIds.length) {
          const { error } = await supabase.from('matches').delete().in('id', removedMatchIds)
          if (error) errors.push(error)
        }
        if (nextState.matches.length) {
          const { error } = await supabase.from('matches').upsert(nextState.matches.map(matchToRow))
          if (error) errors.push(error)
        }
      } catch (err) {
        // supabase-js can throw (rather than resolve with {error}) when the
        // network drops mid-request (e.g. TypeError: Failed to fetch) —
        // this is the case that used to fail totally silently.
        errors.push(err)
      }

      if (errors.length) {
        errors.forEach((e) => console.error('Failed to save tournament data', e))
        const offline = typeof navigator !== 'undefined' && !navigator.onLine
        setSyncStatus(offline ? 'offline' : 'error')
        const first = errors[0]
        return { ok: false, offline, error: (first && (first.message || String(first))) || 'Save failed.' }
      }

      setSyncStatus('saved')
      return { ok: true }
    },
    [isAdmin]
  )

  // `prev` must be read from a ref rather than the `state` closure variable:
  // `update` is memoized once (stable identity) and callers may fire it
  // multiple times before a re-render happens, so `state` here can be stale.
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  const update = useCallback(
    (mutator) => {
      // IMPORTANT: don't put side effects (like `save`, a network write)
      // inside a setState updater function. Under <StrictMode> in
      // development, React intentionally invokes updater functions twice to
      // surface exactly this bug — `mutator` would run twice, generating two
      // different random-ID match sets (see genId()), and both would get
      // saved with nothing to reconcile them, silently doubling the bracket.
      const prev = stateRef.current
      const draft = cloneState(prev)
      mutator(draft)
      stateRef.current = draft
      setState(draft)
      // Callers that need to know whether the write actually reached the
      // server (e.g. to keep a modal open on failure) can `await update(...)`.
      return save(prev, draft)
    },
    [save]
  )

  // Archives the current tournament into tournament_archives (permanent
  // history row), then wipes teams/matches/predictions/suggestions and
  // starts a fresh tournament under the same TOURNAMENT_ID slot with
  // `newName`. This is deliberately separate from resetTournament() /
  // "Reset Tournament", which only clears the bracket and keeps teams —
  // this is for when the tournament is actually over and you want the
  // next one to start clean while keeping a record of this one.
  const startNewTournament = useCallback(
    async (newName) => {
      if (!isAdmin) return { ok: false, error: 'Not authorized.' }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return { ok: false, offline: true, error: 'No internet connection.' }
      }

      const current = stateRef.current
      setSyncStatus('saving')

      try {
        const snapshot = buildArchiveSnapshot(current)
        const { error: archiveErr } = await supabase.from('tournament_archives').insert({
          tournament_id: TOURNAMENT_ID,
          name: snapshot.name,
          format: snapshot.format,
          champion_team_id: snapshot.championTeamId,
          champion_team_name: snapshot.championTeamName,
          team_count: snapshot.teamCount,
        })
        if (archiveErr) throw archiveErr

        const teamIds = current.teams.map((t) => t.id)
        if (teamIds.length) {
          const { error: memErr } = await supabase.from('team_members').delete().in('team_id', teamIds)
          if (memErr) throw memErr
          const { error: predErr } = await supabase.from('predictions').delete().in('team_id', teamIds)
          if (predErr) throw predErr
          const { error: teamErr } = await supabase.from('teams').delete().in('id', teamIds)
          if (teamErr) throw teamErr
        }
        const { error: matchErr } = await supabase
          .from('matches')
          .delete()
          .eq('tournament_id', TOURNAMENT_ID)
        if (matchErr) throw matchErr
        const { error: sugErr } = await supabase
          .from('suggestions')
          .delete()
          .eq('tournament_id', TOURNAMENT_ID)
        if (sugErr) throw sugErr

        const fresh = defaultState()
        fresh.name = newName || fresh.name
        const { error: tErr } = await supabase.from('tournaments').upsert({
          id: TOURNAMENT_ID,
          name: fresh.name,
          format: fresh.format,
          config: fresh.config,
          bracket_meta: null,
          champion_team_id: null,
          updated_at: new Date().toISOString(),
        })
        if (tErr) throw tErr
      } catch (err) {
        console.error('Failed to start new tournament', err)
        const offline = typeof navigator !== 'undefined' && !navigator.onLine
        setSyncStatus(offline ? 'offline' : 'error')
        return { ok: false, offline, error: err.message || String(err) }
      }

      setSyncStatus('saved')
      await loadAll()
      return { ok: true }
    },
    [isAdmin, loadAll]
  )

  return { state, loaded, update, syncStatus, isOnline, startNewTournament }
}