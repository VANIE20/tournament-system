import { useState } from 'react'
import { useTournament } from './hooks/useTournament'
import { useAuth } from './hooks/useAuth'
import { supabase, TOURNAMENT_ID } from './lib/supabaseClient'
import Topbar from './components/Topbar'
import Tabs, { tabsForRole } from './components/Tabs'
import LiveTab from './components/LiveTab'
import DashboardTab from './components/DashboardTab'
import TeamsTab from './components/TeamsTab'
import BracketTab from './components/BracketTab'
import ScheduleTab from './components/ScheduleTab'
import PredictTab from './components/PredictTab'
import HistoryTab from './components/HistoryTab'
import ScoreModal from './components/ScoreModal'
import FooterNote from './components/FooterNote'
import {
  canClearMatch,
  findMatch,
  genId,
  genToken,
  teamName,
  tournamentStarted,
  generateBracket as generateBracketLogic,
  resetTournament as resetTournamentLogic,
  recordScore as recordScoreLogic,
  forfeitMatch as forfeitMatchLogic,
  toggleLive as toggleLiveLogic,
  clearScore as clearScoreLogic,
  assignSchedule,
  assignScheduleByPlan,
  setMatchSlot as setMatchSlotLogic,
  regenerateLeaderToken as regenerateLeaderTokenLogic,
} from './lib/tournamentLogic'

export default function App() {
  const { isAdmin, loading: authLoading, signOut } = useAuth()
  const { state, loaded, update, syncStatus, startNewTournament } = useTournament(isAdmin)
  const [activeTab, setActiveTab] = useState('live')
  const [scoreModalMatchId, setScoreModalMatchId] = useState(null)

  if (!loaded || authLoading) {
    return <div className="loading-screen">Loading tournament data…</div>
  }

  function handleAddTeam(maxMembers) {
    if (tournamentStarted(state)) return
    update((draft) => {
      const n = draft.teams.length + 1
      draft.teams.push({
        id: genId(),
        name: `Team ${n}`,
        logoUrl: '',
        maxMembers: maxMembers || null,
        members: [],
        leaderToken: genToken(),
        leaderUsed: false,
      })
    })
  }
  function handleRemoveTeam(id) {
    if (tournamentStarted(state)) return
    update((draft) => {
      draft.teams = draft.teams.filter((t) => t.id !== id)
      draft.matches = []
      draft.bracketMeta = null
    })
  }
  function handleRenameTeam(id) {
    const team = state.teams.find((t) => t.id === id)
    if (!team) return
    const next = window.prompt('Team name:', team.name)
    if (next === null) return
    const trimmed = next.trim()
    if (!trimmed) return
    update((draft) => {
      const t = draft.teams.find((t) => t.id === id)
      if (t) t.name = trimmed
    })
  }
  function handleRegenerateLeaderToken(id) {
    if (!confirm('Generate a new leader link for this team? The old link will stop working.')) return
    update((draft) => regenerateLeaderTokenLogic(draft, id))
  }
  function handleSaveConfig(values) {
    update((draft) => {
      draft.name = values.name
      draft.config.startDate = values.startDate
      draft.config.endDate = values.endDate
      draft.format = values.format
      draft.config.startTime = values.startTime
      draft.config.dayEndTime = values.dayEndTime
      draft.config.bestOf = values.bestOf
      draft.config.gameMins = values.gameMins
      draft.config.restMins = values.restMins
      if (draft.matches.length > 0) assignSchedule(draft)
    })
  }
  function handleTogglePlayDay(day) {
    update((draft) => {
      const set = new Set(draft.config.playDays)
      if (set.has(day)) set.delete(day)
      else set.add(day)
      draft.config.playDays = Array.from(set).sort()
      // Only re-run the even auto-fill here — a saved weekly plan is
      // untouched by play-day toggles and stays in control of the
      // schedule until the admin explicitly regenerates or clears it.
      if (!(draft.config.weeklyPlan && draft.config.weeklyPlan.length)) assignSchedule(draft)
    })
  }
  // Regenerates using the even auto-fill, ignoring any saved weekly plan —
  // the "go back to automatic" escape hatch.
  function handleAutoFillSchedule() {
    update((draft) => assignSchedule(draft))
  }
  // Saves the weekly plan (list of { date, count }) onto config and, if
  // matches already exist, immediately re-lays them out onto it.
  function handleSaveWeeklyPlan(plan) {
    update((draft) => {
      draft.config.weeklyPlan = plan
      if (draft.matches.length > 0) assignScheduleByPlan(draft, plan)
    })
  }
  // Per-match manual override — moves just this one match, leaving
  // everything else (and the saved plan) untouched.
  function handleEditMatchSlot(matchId, date, time) {
    update((draft) => setMatchSlotLogic(draft, matchId, date, time))
  }
  function handleGenerateBracket(seedOrder) {
    if (tournamentStarted(state)) {
      alert('Bracket is locked — games have already started. Use Reset Tournament first if you really need to rebuild it.')
      return
    }
    if (state.teams.length < 2) return
    update((draft) => generateBracketLogic(draft, seedOrder))
  }
  function handleResetTournament() {
    if (!confirm('Reset the entire tournament? This clears the bracket, schedule, and all results. Teams and setup stay.')) return
    update((draft) => resetTournamentLogic(draft))
  }
  async function handleStartNewTournament() {
    if (
      !confirm(
        `Archive "${state.name}" and start a new tournament? This permanently records the current champion and removes all current teams, matches, and predictions. This can't be undone.`
      )
    )
      return
    const name = window.prompt('Name for the new tournament:', 'New Tournament')
    if (name === null) return
    const trimmed = name.trim()
    const result = await startNewTournament(trimmed || undefined)
    if (!result.ok) {
      alert(result.error || 'Failed to start new tournament.')
    }
  }
  function handleOpenScore(matchId) {
    setScoreModalMatchId(matchId)
  }
  function handleCloseModal() {
    setScoreModalMatchId(null)
  }
  async function handleSubmitScore(matchId, a, b) {
    // Wait for the write to actually land before closing the modal — a
    // dropped connection returns { ok: false } instead of silently losing
    // the score, and ScoreModal keeps itself open to show that.
    const result = await update((draft) => recordScoreLogic(draft, matchId, a, b))
    if (result.ok) setScoreModalMatchId(null)
    return result
  }
  function handleForfeit(match, slot) {
    const name = teamName(state, slot === 'A' ? match.teamA : match.teamB)
    if (!confirm(`Declare forfeit for ${name}? Their opponent wins this match.`)) return
    update((draft) => forfeitMatchLogic(draft, match.id, slot))
  }
  function handleToggleLive(matchId) {
    update((draft) => toggleLiveLogic(draft, matchId))
  }
  function handleClearScore(matchId) {
    const m = findMatch(state.matches, matchId)
    if (!m || !m.winner) return
    if (!canClearMatch(state, m)) {
      alert("Can't clear this — the next match already has a result. Clear that one first.")
      return
    }
    update((draft) => clearScoreLogic(draft, matchId))
  }
  function handleStreamUrlChange(matchId, url) {
    update((draft) => {
      const m = findMatch(draft.matches, matchId)
      if (m) m.streamUrl = url
    })
  }
  async function handleAddSuggestion(text) {
    // Direct insert, not routed through update(): a guest submitting this
    // isn't authenticated, and RLS on tournaments/teams/matches blocks
    // anon writes there entirely. `suggestions` has its own anon-insert-only
    // policy — anyone can add one, only the admin can read them back.
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { ok: false, offline: true }
    }
    try {
      const { error } = await supabase.from('suggestions').insert({ id: genId(), tournament_id: TOURNAMENT_ID, text })
      if (error) {
        console.error('Failed to submit suggestion', error)
        return { ok: false }
      }
      return { ok: true }
    } catch (err) {
      console.error('Failed to submit suggestion', err)
      const offline = typeof navigator !== 'undefined' && !navigator.onLine
      return { ok: false, offline }
    }
  }

  const tabs = tabsForRole(isAdmin)
  const effectiveTab = tabs.some((t) => t.id === activeTab) ? activeTab : 'live'

  const matchActions = {
    onToggleLive: handleToggleLive,
    onForfeit: handleForfeit,
    onClearScore: handleClearScore,
    onStreamUrlChange: handleStreamUrlChange,
  }

  const scoreModalMatch = scoreModalMatchId ? findMatch(state.matches, scoreModalMatchId) : null

  return (
    <div id="app">
      <Topbar
        tournamentName={state.name}
        isAdmin={isAdmin}
        onSignOut={signOut}
        suggestions={state.suggestions}
        onAddSuggestion={handleAddSuggestion}
        syncStatus={syncStatus}
      />
      <Tabs isAdmin={isAdmin} activeTab={effectiveTab} onSetTab={setActiveTab} />
      <div id="tabContent">
        {effectiveTab === 'live' && <LiveTab state={state} isAdmin={isAdmin} {...matchActions} />}
        {effectiveTab === 'dashboard' && isAdmin && (
          <DashboardTab state={state} onSaveConfig={handleSaveConfig} onTogglePlayDay={handleTogglePlayDay} />
        )}
        {effectiveTab === 'teams' && (
          <TeamsTab
            state={state}
            isAdmin={isAdmin}
            onAddTeam={handleAddTeam}
            onRemoveTeam={handleRemoveTeam}
            onRegenerateLeaderToken={handleRegenerateLeaderToken}
            onRenameTeam={handleRenameTeam}
          />
        )}
        {effectiveTab === 'bracket' && (
          <BracketTab
            state={state}
            isAdmin={isAdmin}
            onGenerateBracket={handleGenerateBracket}
            onResetTournament={handleResetTournament}
            onOpenScore={handleOpenScore}
            {...matchActions}
          />
        )}
        {effectiveTab === 'schedule' && (
          <ScheduleTab
            state={state}
            isAdmin={isAdmin}
            onAutoFillSchedule={handleAutoFillSchedule}
            onSaveWeeklyPlan={handleSaveWeeklyPlan}
            onEditMatchSlot={handleEditMatchSlot}
          />
        )}
        {effectiveTab === 'predict' && <PredictTab state={state} />}
        {effectiveTab === 'history' && (
          <HistoryTab state={state} isAdmin={isAdmin} onStartNewTournament={handleStartNewTournament} />
        )}
      </div>
      <FooterNote />
      {scoreModalMatch && (
        <ScoreModal state={state} match={scoreModalMatch} onClose={handleCloseModal} onSubmit={handleSubmitScore} />
      )}
    </div>
  )
}