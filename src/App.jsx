import { useState } from 'react'
import { useTournament } from './hooks/useTournament'
import { useAuth } from './hooks/useAuth'
import Topbar from './components/Topbar'
import Tabs, { tabsForRole } from './components/Tabs'
import LiveTab from './components/LiveTab'
import DashboardTab from './components/DashboardTab'
import TeamsTab from './components/TeamsTab'
import BracketTab from './components/BracketTab'
import ScheduleTab from './components/ScheduleTab'
import ScoreModal from './components/ScoreModal'
import FooterNote from './components/FooterNote'
import {
  canClearMatch,
  findMatch,
  genId,
  teamName,
  tournamentStarted,
  generateBracket as generateBracketLogic,
  resetTournament as resetTournamentLogic,
  recordScore as recordScoreLogic,
  forfeitMatch as forfeitMatchLogic,
  toggleLive as toggleLiveLogic,
  clearScore as clearScoreLogic,
  assignSchedule,
} from './lib/tournamentLogic'

export default function App() {
  const { state, loaded, update } = useTournament()
  const { isAdmin, loading: authLoading, signOut } = useAuth()
  const [activeTab, setActiveTab] = useState('live')
  const [scoreModalMatchId, setScoreModalMatchId] = useState(null)

  if (!loaded || authLoading) {
    return <div className="loading-screen">Loading tournament data…</div>
  }

  function handleAddTeam(name, logoUrl) {
    if (tournamentStarted(state)) return
    update((draft) => {
      draft.teams.push({ id: genId(), name, logoUrl })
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
      assignSchedule(draft)
    })
  }
  function handleGenerateBracket() {
    if (tournamentStarted(state)) {
      alert('Bracket is locked — games have already started. Use Reset Tournament first if you really need to rebuild it.')
      return
    }
    if (state.teams.length < 2) return
    update((draft) => generateBracketLogic(draft))
  }
  function handleResetTournament() {
    if (!confirm('Reset the entire tournament? This clears the bracket, schedule, and all results. Teams and setup stay.')) return
    update((draft) => resetTournamentLogic(draft))
  }
  function handleOpenScore(matchId) {
    setScoreModalMatchId(matchId)
  }
  function handleCloseModal() {
    setScoreModalMatchId(null)
  }
  function handleSubmitScore(matchId, a, b) {
    update((draft) => recordScoreLogic(draft, matchId, a, b))
    setScoreModalMatchId(null)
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
      <Topbar tournamentName={state.name} isAdmin={isAdmin} onSignOut={signOut} />
      <Tabs isAdmin={isAdmin} activeTab={effectiveTab} onSetTab={setActiveTab} />
      <div id="tabContent">
        {effectiveTab === 'live' && <LiveTab state={state} isAdmin={isAdmin} {...matchActions} />}
        {effectiveTab === 'dashboard' && isAdmin && (
          <DashboardTab state={state} onSaveConfig={handleSaveConfig} onTogglePlayDay={handleTogglePlayDay} />
        )}
        {effectiveTab === 'teams' && (
          <TeamsTab state={state} isAdmin={isAdmin} onAddTeam={handleAddTeam} onRemoveTeam={handleRemoveTeam} />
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
        {effectiveTab === 'schedule' && <ScheduleTab state={state} />}
      </div>
      <FooterNote />
      {scoreModalMatch && (
        <ScoreModal state={state} match={scoreModalMatch} onClose={handleCloseModal} onSubmit={handleSubmitScore} />
      )}
    </div>
  )
}
