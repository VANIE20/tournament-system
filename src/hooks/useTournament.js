import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, TOURNAMENT_ID } from '../lib/supabaseClient'
import { cloneState, defaultState } from '../lib/tournamentLogic'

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
    if (isAdmin && teamsRes.data && teamsRes.data.length) {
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
      if (!isAdmin) return
      const { error: tErr } = await supabase.from('tournaments').upsert({
        id: TOURNAMENT_ID,
        name: nextState.name,
        format: nextState.format,
        config: nextState.config,
        bracket_meta: nextState.bracketMeta,
        updated_at: new Date().toISOString(),
      })
      if (tErr) console.error('Failed to save tournament', tErr)

      const prevTeamIds = new Set(prevState.teams.map((t) => t.id))
      const nextTeamIds = new Set(nextState.teams.map((t) => t.id))
      const removedTeamIds = [...prevTeamIds].filter((id) => !nextTeamIds.has(id))
      if (removedTeamIds.length) {
        const { error } = await supabase.from('teams').delete().in('id', removedTeamIds)
        if (error) console.error('Failed to delete teams', error)
      }
      if (nextState.teams.length) {
        const { error } = await supabase.from('teams').upsert(nextState.teams.map(teamToRow))
        if (error) console.error('Failed to save teams', error)
      }

      const prevMatchIds = new Set(prevState.matches.map((m) => m.id))
      const nextMatchIds = new Set(nextState.matches.map((m) => m.id))
      const removedMatchIds = [...prevMatchIds].filter((id) => !nextMatchIds.has(id))
      if (removedMatchIds.length) {
        const { error } = await supabase.from('matches').delete().in('id', removedMatchIds)
        if (error) console.error('Failed to delete matches', error)
      }
      if (nextState.matches.length) {
        const { error } = await supabase.from('matches').upsert(nextState.matches.map(matchToRow))
        if (error) console.error('Failed to save matches', error)
      }
    },
    [isAdmin]
  )

  const update = useCallback(
    (mutator) => {
      setState((prev) => {
        const draft = cloneState(prev)
        mutator(draft)
        save(prev, draft)
        return draft
      })
    },
    [save]
  )

  return { state, loaded, update }
}