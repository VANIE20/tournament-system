// Pure logic for Bracket Ops, ported from the original vanilla-JS build.
// Every function here either reads state (no mutation) or mutates a
// "draft" object that the caller owns (see useTournament's `update`).

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function toLocalISO(d) {
  // Date-only conversion using LOCAL date parts. toISOString() converts to
  // UTC first, which silently shifts the date backward a day for any
  // positive UTC offset (e.g. UTC+8).
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
export function todayISO() {
  return toLocalISO(new Date())
}
export function addDaysISO(iso, n) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return toLocalISO(d)
}
export function genId() {
  return 'm' + Math.random().toString(36).slice(2, 9)
}
// Longer, higher-entropy id for leader links since these get shared over
// chat/email and shouldn't be easy to guess or collide.
export function genToken() {
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6)
}
export function cloneState(state) {
  return JSON.parse(JSON.stringify(state))
}

export function defaultState() {
  return {
    name: 'Summer Clash',
    teams: [],
    format: 'roundrobin', // roundrobin | single | double
    config: {
      startDate: todayISO(),
      endDate: addDaysISO(todayISO(), 28),
      playDays: [6, 0], // Sat, Sun
      startTime: '17:00',
      dayEndTime: '23:00',
      gameMins: 40,
      restMins: 10,
      bestOf: 3,
      // Optional manual schedule plan: an ordered list of
      // { date: 'YYYY-MM-DD', count: number }. When present (non-empty),
      // generateBracket/regeneration uses assignScheduleByPlan instead of
      // the even auto-fill in assignSchedule. See assignScheduleByPlan.
      weeklyPlan: [],
    },
    matches: [],
    bracketMeta: null, // {wbRounds, lbRounds, gfId} for double elim rendering
    championTeamId: null, // persisted snapshot of getChampion(state)?.teamId once decided
    suggestions: [],
  }
}

/* ---------------- CALCULATOR ---------------- */
export function matchDurationMins(cfg) {
  return cfg.bestOf * cfg.gameMins + (cfg.bestOf - 1) * cfg.restMins
}
export function slotDurationMins(cfg) {
  return matchDurationMins(cfg) + cfg.restMins
}
export function timeToMins(t) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
export function minsToTime(m) {
  m = ((m % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  const mm = m % 60
  return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0')
}
export function eligibleDates(cfg) {
  const dates = []
  let d = new Date(cfg.startDate + 'T00:00:00')
  const end = new Date(cfg.endDate + 'T00:00:00')
  while (d <= end) {
    if (cfg.playDays.includes(d.getDay())) dates.push(toLocalISO(d))
    d.setDate(d.getDate() + 1)
  }
  return dates
}
export function slotsPerDay(cfg) {
  const avail = timeToMins(cfg.dayEndTime) - timeToMins(cfg.startTime)
  if (avail <= 0) return 0
  return Math.floor(avail / slotDurationMins(cfg))
}
export function requiredMatches(format, n) {
  if (n < 2) return 0
  if (format === 'roundrobin') return (n * (n - 1)) / 2
  if (format === 'single') return n - 1
  if (format === 'double') return 2 * n - 2
  return 0
}
export function maxTeamsForSlots(format, totalSlots) {
  if (totalSlots < 1) return 0
  let n = 1
  while (requiredMatches(format, n + 1) <= totalSlots) {
    n++
    if (n > 2000) break
  }
  return n
}
export function calcSummary(state) {
  const cfg = state.config
  const dates = eligibleDates(cfg)
  const perDay = slotsPerDay(cfg)
  const totalSlots = perDay * dates.length
  const maxTeams = maxTeamsForSlots(state.format, totalSlots)
  const n = state.teams.length
  const needed = requiredMatches(state.format, n)
  let daysNeeded = perDay > 0 ? Math.ceil(needed / perDay) : Infinity
  let projectedDate = null
  if (perDay > 0 && n >= 2 && daysNeeded <= dates.length) {
    projectedDate = dates[daysNeeded - 1]
  } else if (perDay > 0 && n >= 2 && dates.length > 0) {
    const remainingDays = daysNeeded - dates.length
    let d = new Date((dates.length ? dates[dates.length - 1] : cfg.startDate) + 'T00:00:00')
    let count = 0
    while (count < remainingDays) {
      d.setDate(d.getDate() + 1)
      if (cfg.playDays.includes(d.getDay())) count++
    }
    projectedDate = toLocalISO(d)
  }
  const slotDeficit = n >= 2 ? Math.max(0, needed - totalSlots) : 0
  return {
    matchLen: matchDurationMins(cfg),
    slotLen: slotDurationMins(cfg),
    playDates: dates,
    perDay,
    totalSlots,
    maxTeams,
    n,
    needed,
    daysNeeded,
    projectedDate,
    slotDeficit,
    fits: n >= 2 ? !!(projectedDate && projectedDate <= cfg.endDate) : null,
  }
}
export function formatLabel(f) {
  return f === 'roundrobin' ? 'round robin' : f === 'single' ? 'single elim' : 'double elim'
}

/* ---------------- BRACKET GENERATION ---------------- */
function nextPow2(n) {
  let p = 1
  while (p < n) p *= 2
  return p
}
function newMatch(bracket, roundLabel, teamA, teamB) {
  return {
    id: genId(),
    bracket,
    roundLabel,
    teamA: teamA || null,
    teamB: teamB || null,
    scoreA: null,
    scoreB: null,
    winner: null,
    winnerTo: null,
    loserTo: null,
    slotDate: null,
    slotTime: null,
    streamUrl: '',
    live: false,
    forfeited: false,
    started: false,
  }
}

function genRoundRobin(teams) {
  let arr = teams.map((t) => t.id)
  if (arr.length % 2 !== 0) arr.push(null)
  const n = arr.length
  const all = []
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i]
      const b = arr[n - 1 - i]
      if (a !== null && b !== null) all.push(newMatch('RR', 'Round ' + (r + 1), a, b))
    }
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)]
  }
  return { matches: all, meta: { rounds: n - 1 } }
}

function genSingleElim(teams) {
  const n = teams.length
  const size = nextPow2(n)
  let slots = teams.map((t) => t.id)
  for (let i = 0; i < size - n; i++) slots.push(null)
  let rounds = []
  let cur = []
  for (let i = 0; i < slots.length; i += 2) cur.push(newMatch('W', 'R1', slots[i], slots[i + 1]))
  rounds.push(cur)
  while (cur.length > 1) {
    let next = []
    for (let i = 0; i < cur.length; i += 2) {
      const m = newMatch('W', 'R' + (rounds.length + 1), null, null)
      cur[i].winnerTo = { id: m.id, slot: 'A' }
      cur[i + 1].winnerTo = { id: m.id, slot: 'B' }
      next.push(m)
    }
    rounds.push(next)
    cur = next
  }
  rounds[rounds.length - 1][0].roundLabel = 'Final'
  const all = rounds.flat()
  resolveByes(all)
  return { matches: all, meta: { wbRounds: rounds.length } }
}

function genDoubleElim(teams) {
  const n = teams.length
  const size = nextPow2(n)
  let slots = teams.map((t) => t.id)
  for (let i = 0; i < size - n; i++) slots.push(null)
  let wb = []
  let cur = []
  for (let i = 0; i < slots.length; i += 2) cur.push(newMatch('W', 'WB R1', slots[i], slots[i + 1]))
  wb.push(cur)
  while (cur.length > 1) {
    let next = []
    for (let i = 0; i < cur.length; i += 2) {
      const m = newMatch('W', 'WB R' + (wb.length + 1), null, null)
      cur[i].winnerTo = { id: m.id, slot: 'A' }
      cur[i + 1].winnerTo = { id: m.id, slot: 'B' }
      next.push(m)
    }
    wb.push(next)
    cur = next
  }
  wb[wb.length - 1][0].roundLabel = 'WB Final'
  const r = wb.length
  let lb = []
  let survivors = null
  if (r >= 2 && wb[0].length >= 2) {
    let round = []
    for (let i = 0; i < wb[0].length; i += 2) {
      const m = newMatch('L', 'LB R1', null, null)
      wb[0][i].loserTo = { id: m.id, slot: 'A' }
      wb[0][i + 1].loserTo = { id: m.id, slot: 'B' }
      round.push(m)
    }
    lb.push(round)
    survivors = round
  }
  let lbNum = 2
  for (let k = 1; k < r; k++) {
    let major = []
    for (let i = 0; i < wb[k].length; i++) {
      const m = newMatch('L', 'LB R' + lbNum, null, null)
      if (survivors) survivors[i].winnerTo = { id: m.id, slot: 'A' }
      wb[k][i].loserTo = { id: m.id, slot: 'B' }
      major.push(m)
    }
    lb.push(major)
    lbNum++
    if (wb[k].length > 1) {
      let minor = []
      for (let i = 0; i < major.length; i += 2) {
        const m = newMatch('L', 'LB R' + lbNum, null, null)
        major[i].winnerTo = { id: m.id, slot: 'A' }
        major[i + 1].winnerTo = { id: m.id, slot: 'B' }
        minor.push(m)
      }
      lb.push(minor)
      lbNum++
      survivors = minor
    } else {
      survivors = major
    }
  }
  const gf = newMatch('GF', 'Grand Final', null, null)
  wb[r - 1][0].winnerTo = { id: gf.id, slot: 'A' }
  if (survivors) survivors[0].winnerTo = { id: gf.id, slot: 'B' }
  const all = [...wb.flat(), ...lb.flat(), gf]
  resolveByes(all)
  return { matches: all, meta: { wbRounds: wb.length, lbRounds: lb.length, gfId: gf.id } }
}

export function findMatch(matches, id) {
  return matches.find((m) => m.id === id)
}

function resolveByes(matches) {
  let changed = true
  while (changed) {
    changed = false
    for (const m of matches) {
      if (m.winner) continue
      if ((m.teamA === null) !== (m.teamB === null)) {
        const w = m.teamA !== null ? m.teamA : m.teamB
        m.winner = w
        m.scoreA = null
        m.scoreB = null
        propagateWinner(m, w, matches)
        changed = true
      }
    }
  }
}
function propagateWinner(m, winnerId, pool) {
  if (m.winnerTo) {
    const target = pool.find((x) => x.id === m.winnerTo.id)
    if (target) {
      if (m.winnerTo.slot === 'A') target.teamA = winnerId
      else target.teamB = winnerId
    }
  }
  const loserId = m.teamA === winnerId ? m.teamB : m.teamA
  if (m.loserTo && loserId) {
    const target = pool.find((x) => x.id === m.loserTo.id)
    if (target) {
      if (m.loserTo.slot === 'A') target.teamA = loserId
      else target.teamB = loserId
    }
  }
}

// Mutates `draft`. Caller must check tournamentStarted(draft) first.
// `seedOrder`, if given, is an array of team ids controlling bracket seed
// position (index 0 = seed 1). Any team ids missing from it are appended in
// their existing order, so a stale/partial order never drops a team.
export function shuffleTeams(teams) {
  const arr = teams.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}
export function generateBracket(draft, seedOrder) {
  let teams = draft.teams
  if (teams.length < 2) return
  if (seedOrder && seedOrder.length) {
    const byId = new Map(teams.map((t) => [t.id, t]))
    const ordered = seedOrder.map((id) => byId.get(id)).filter(Boolean)
    const seen = new Set(ordered.map((t) => t.id))
    for (const t of teams) if (!seen.has(t.id)) ordered.push(t)
    teams = ordered
  }
  let result
  if (draft.format === 'roundrobin') result = genRoundRobin(teams)
  else if (draft.format === 'single') result = genSingleElim(teams)
  else result = genDoubleElim(teams)
  draft.matches = result.matches
  draft.bracketMeta = result.meta
  if (draft.config.weeklyPlan && draft.config.weeklyPlan.length) {
    assignScheduleByPlan(draft, draft.config.weeklyPlan)
  } else {
    assignSchedule(draft)
  }
}

/* ---------------- SCHEDULING ---------------- */
export function isByeMatch(m) {
  return m.winner !== null && (m.teamA === null || m.teamB === null)
}
function orderedMatchesForSchedule(draft) {
  const playable = draft.matches.filter((m) => !isByeMatch(m))
  if (draft.format === 'roundrobin') {
    return playable.sort(
      (a, b) => parseInt(a.roundLabel.replace(/\D/g, '')) - parseInt(b.roundLabel.replace(/\D/g, ''))
    )
  }
  const rank = (m) => {
    if (m.bracket === 'GF') return 9999
    const n = parseInt((m.roundLabel.match(/\d+/) || ['0'])[0])
    return n * 2 + (m.bracket === 'L' ? 1 : 0)
  }
  return playable.sort((a, b) => rank(a) - rank(b))
}
export function assignSchedule(draft) {
  const cfg = draft.config
  const dates = eligibleDates(cfg)
  const perDay = slotsPerDay(cfg)
  const ordered = orderedMatchesForSchedule(draft)
  let di = 0
  let si = 0
  for (const m of ordered) {
    if (di >= dates.length) {
      m.slotDate = null
      m.slotTime = null
      continue
    }
    const startMins = timeToMins(cfg.startTime) + si * slotDurationMins(cfg)
    m.slotDate = dates[di]
    m.slotTime = minsToTime(startMins)
    si++
    if (si >= perDay) {
      si = 0
      di++
    }
  }
}

// Manual/custom scheduling: `plan` is an ordered list of
// { date: 'YYYY-MM-DD', count: number }, e.g. what an admin types in as
// "Aug 30 - 2 matches, Sep 6 - 3 matches, ...". Matches are placed onto
// those dates in the same order assignSchedule uses (round order for round
// robin), `count` per date, time-of-day spaced using the existing
// game/rest-length math. Any matches beyond the plan's total capacity are
// left unscheduled (slotDate/slotTime = null) rather than silently dropped,
// same as assignSchedule's past-deadline overflow — the admin can extend
// the plan or add more rows and regenerate.
export function assignScheduleByPlan(draft, plan) {
  const cfg = draft.config
  const ordered = orderedMatchesForSchedule(draft)
  const step = slotDurationMins(cfg)
  const startMins = timeToMins(cfg.startTime)
  let mi = 0
  for (const entry of plan || []) {
    if (!entry || !entry.date) continue
    const count = Math.max(0, parseInt(entry.count, 10) || 0)
    for (let i = 0; i < count && mi < ordered.length; i++, mi++) {
      ordered[mi].slotDate = entry.date
      ordered[mi].slotTime = minsToTime(startMins + i * step)
    }
  }
  for (; mi < ordered.length; mi++) {
    ordered[mi].slotDate = null
    ordered[mi].slotTime = null
  }
}
// Total matches a plan places (sum of each row's count) — used for readouts
// like "10 of 21 matches placed" while an admin is building the plan out.
export function planCapacity(plan) {
  return (plan || []).reduce((sum, e) => sum + Math.max(0, parseInt(e && e.count, 10) || 0), 0)
}
// Moves exactly one match to a given date/time (or clears it, if date is
// falsy) without touching any other match's slot — the "override this one
// match by hand" escape hatch on top of either auto-fill or a plan.
export function setMatchSlot(draft, matchId, date, time) {
  const m = findMatch(draft.matches, matchId)
  if (!m) return
  m.slotDate = date || null
  m.slotTime = date ? time || '00:00' : null
}

/* ---------------- SCORING ---------------- */
export function tournamentStarted(state) {
  return state.matches.some((m) => m.started)
}

/* ---------------- TEAM MEMBERS / LEADER LINKS ---------------- */
export function findTeamByToken(state, token) {
  return state.teams.find((t) => t.leaderToken === token) || null
}
export function rosterLocked(state, team) {
  // Locked once games start, OR once the leader has already finished
  // their one-time setup for this team.
  return tournamentStarted(state) || !!(team && team.leaderUsed)
}
export function addTeamMember(draft, teamId, realName, username) {
  const team = draft.teams.find((t) => t.id === teamId)
  if (!team) return
  if (!Array.isArray(team.members)) team.members = []
  const cap = team.maxMembers
  if (cap && team.members.length >= cap) return
  team.members.push({ id: genId(), realName, username })
}
export function removeTeamMember(draft, teamId, memberId) {
  const team = draft.teams.find((t) => t.id === teamId)
  if (!team) return
  team.members = (team.members || []).filter((m) => m.id !== memberId)
}
export function finishLeaderSetup(draft, teamId) {
  const team = draft.teams.find((t) => t.id === teamId)
  if (!team) return
  team.leaderUsed = true
}
export function regenerateLeaderToken(draft, teamId) {
  const team = draft.teams.find((t) => t.id === teamId)
  if (!team) return
  team.leaderToken = genToken()
  team.leaderUsed = false
}
export function recordScore(draft, matchId, scoreA, scoreB) {
  const m = findMatch(draft.matches, matchId)
  if (!m || m.winner) return
  m.scoreA = scoreA
  m.scoreB = scoreB
  m.winner = scoreA > scoreB ? m.teamA : m.teamB
  m.started = true
  m.live = false
  propagateWinner(m, m.winner, draft.matches)
  resolveByes(draft.matches)
}
export function forfeitMatch(draft, matchId, loserSlot) {
  const m = findMatch(draft.matches, matchId)
  if (!m || m.winner) return
  if (m.teamA === null || m.teamB === null) return
  const winner = loserSlot === 'A' ? m.teamB : m.teamA
  m.winner = winner
  m.forfeited = true
  m.started = true
  m.live = false
  m.scoreA = null
  m.scoreB = null
  propagateWinner(m, winner, draft.matches)
  resolveByes(draft.matches)
}
export function toggleLive(draft, matchId) {
  const m = findMatch(draft.matches, matchId)
  if (!m || m.winner || m.teamA === null || m.teamB === null) return
  m.live = !m.live
}
export function canClearMatch(state, m) {
  if (!m.winnerTo) return true
  const target = findMatch(state.matches, m.winnerTo.id)
  return !target || !target.started
}
// Returns false (and leaves draft untouched) if blocked by a downstream result.
export function clearScore(draft, matchId) {
  const m = findMatch(draft.matches, matchId)
  if (!m || !m.winner) return true
  if (!canClearMatch(draft, m)) return false
  if (m.winnerTo) {
    const t = findMatch(draft.matches, m.winnerTo.id)
    if (t) {
      if (m.winnerTo.slot === 'A') t.teamA = null
      else t.teamB = null
    }
  }
  if (m.loserTo) {
    const t = findMatch(draft.matches, m.loserTo.id)
    if (t) {
      if (m.loserTo.slot === 'A') t.teamA = null
      else t.teamB = null
    }
  }
  m.scoreA = null
  m.scoreB = null
  m.winner = null
  m.forfeited = false
  return true
}
export function resetTournament(draft) {
  draft.matches = []
  draft.bracketMeta = null
}

// Snapshot used when archiving a finished tournament into
// tournament_archives, right before wiping state for a new one. Champion
// fields are null when called on an undecided tournament — callers should
// generally only archive once getChampion(state) is non-null, but this
// stays safe either way rather than throwing.
export function buildArchiveSnapshot(state) {
  const champion = getChampion(state)
  return {
    name: state.name,
    format: state.format,
    championTeamId: champion ? champion.teamId : null,
    championTeamName: champion ? champion.team.name : null,
    teamCount: state.teams.length,
  }
}

/* ---------------- STANDINGS (round robin) ---------------- */
export function standings(state) {
  const rows = state.teams.map((t) => ({ id: t.id, name: t.name, w: 0, l: 0, played: 0 }))
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]))
  state.matches.forEach((m) => {
    if (!m.winner) return
    const loser = m.winner === m.teamA ? m.teamB : m.teamA
    if (byId[m.winner]) {
      byId[m.winner].w++
      byId[m.winner].played++
    }
    if (byId[loser]) {
      byId[loser].l++
      byId[loser].played++
    }
  })
  return rows.sort((a, b) => b.w - a.w || a.l - b.l)
}

/* ---------------- READ HELPERS ---------------- */
export function teamName(state, id) {
  if (id === null || id === undefined) return 'BYE'
  const t = state.teams.find((t) => t.id === id)
  return t ? t.name : 'TBD'
}
export function fmtDateLong(iso) {
  if (!iso) return '—'
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}
export function fmtTime12(t) {
  if (!t) return ''
  let [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  h = h % 12
  if (h === 0) h = 12
  return h + ':' + String(m).padStart(2, '0') + ' ' + ap
}
export function initials(name) {
  return (name || '?')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}
export function shortName(state, id) {
  const n = teamName(state, id)
  return n.length > 10 ? n.slice(0, 9) + '…' : n
}

export function liveMatches(state) {
  return state.matches.filter((m) => m.live && !m.winner)
}
export function upNextMatches(state, n) {
  const list = state.matches.filter((m) => !m.winner && !m.live && m.teamA !== null && m.teamB !== null)
  list.sort((a, b) => {
    const ta = a.slotDate ? a.slotDate + a.slotTime : '9999-99-99'
    const tb = b.slotDate ? b.slotDate + b.slotTime : '9999-99-99'
    return ta.localeCompare(tb)
  })
  return list.slice(0, n)
}
/* ---------------- CHAMPION ---------------- */
// Returns { teamId, team } once the tournament has a decided winner, or null
// if it hasn't finished yet (or has no matches at all).
export function getChampion(state) {
  if (!state.matches.length) return null
  let teamId = null
  if (state.format === 'roundrobin') {
    if (!state.matches.every((m) => m.winner)) return null
    const rows = standings(state)
    if (!rows.length) return null
    // Only declare a champion when the top spot isn't tied on wins — a tie
    // means the bracket alone can't say who won.
    if (rows.length > 1 && rows[0].w === rows[1].w) return null
    teamId = rows[0].id
  } else if (state.format === 'single') {
    const final = state.matches.find((m) => m.bracket === 'W' && m.roundLabel === 'Final')
    if (!final || !final.winner) return null
    teamId = final.winner
  } else {
    const gf = state.bracketMeta && state.bracketMeta.gfId ? findMatch(state.matches, state.bracketMeta.gfId) : null
    if (!gf || !gf.winner) return null
    teamId = gf.winner
  }
  const team = state.teams.find((t) => t.id === teamId) || null
  if (!team) return null
  return { teamId, team }
}

export function groupByRound(matches) {
  const map = {}
  matches.forEach((m) => {
    ;(map[m.roundLabel] = map[m.roundLabel] || []).push(m)
  })
  return map
}