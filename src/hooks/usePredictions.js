import { useCallback, useEffect, useState } from 'react'
import { supabase, TOURNAMENT_ID } from '../lib/supabaseClient'
import { getDeviceId } from '../lib/deviceId'

// Unique-constraint violation code from Postgres — thrown when this device
// (or a duplicate insert from a race, e.g. two tabs) already has a row.
const UNIQUE_VIOLATION = '23505'

export function usePredictions() {
  const [counts, setCounts] = useState({})
  const [myVote, setMyVote] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const deviceId = getDeviceId()
    const { data, error: err } = await supabase
      .from('predictions')
      .select('team_id, device_id')
      .eq('tournament_id', TOURNAMENT_ID)
    if (err) {
      console.error('Failed to load predictions', err)
    } else {
      const c = {}
      let mine = null
      ;(data || []).forEach((row) => {
        c[row.team_id] = (c[row.team_id] || 0) + 1
        if (row.device_id === deviceId) mine = row.team_id
      })
      setCounts(c)
      setMyVote(mine)
    }
    setLoaded(true)
  }, [])

  useEffect(() => {
    load()
    const channel = supabase
      .channel('predictions_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'predictions', filter: `tournament_id=eq.${TOURNAMENT_ID}` },
        () => load()
      )
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [load])

  async function submitVote(teamId) {
    if (myVote) return { ok: false, reason: 'already-voted' }
    setSubmitting(true)
    setError('')
    const deviceId = getDeviceId()
    const { error: err } = await supabase.from('predictions').insert({
      id: 'p' + Math.random().toString(36).slice(2, 9),
      tournament_id: TOURNAMENT_ID,
      device_id: deviceId,
      team_id: teamId,
    })
    setSubmitting(false)
    if (err) {
      if (err.code === UNIQUE_VIOLATION) {
        // Another tab on this device (or a retry) already recorded a vote —
        // reload to pick up the real state instead of trusting local state.
        await load()
        return { ok: false, reason: 'already-voted' }
      }
      console.error('Failed to submit prediction', err)
      setError("Couldn't submit — try again.")
      return { ok: false, reason: 'error' }
    }
    setMyVote(teamId)
    setCounts((c) => ({ ...c, [teamId]: (c[teamId] || 0) + 1 }))
    return { ok: true }
  }

  return { counts, myVote, loaded, submitting, error, submitVote }
}