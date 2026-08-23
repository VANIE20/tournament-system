import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, TOURNAMENT_ROW_ID } from '../lib/supabaseClient'
import { cloneState, defaultState } from '../lib/tournamentLogic'

// Mirrors the original window.storage.get/set('tournament-state', true) —
// one shared row, everyone who opens the app reads/writes the same record,
// kept in sync live via Supabase Realtime.
export function useTournament() {
  const [state, setState] = useState(defaultState)
  const [loaded, setLoaded] = useState(false)
  const lastSyncedJson = useRef(null)
  const saveTimer = useRef(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const { data, error } = await supabase
        .from('tournament_state')
        .select('data')
        .eq('id', TOURNAMENT_ROW_ID)
        .maybeSingle()
      if (cancelled) return
      if (error) {
        console.error('Failed to load tournament state', error)
      } else if (data && data.data) {
        setState(data.data)
        lastSyncedJson.current = JSON.stringify(data.data)
      }
      setLoaded(true)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  // Live sync: pick up changes made by other tabs/devices (admin + guests
  // sharing the same link).
  useEffect(() => {
    const channel = supabase
      .channel('tournament_state_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tournament_state', filter: `id=eq.${TOURNAMENT_ROW_ID}` },
        (payload) => {
          const incoming = payload.new && payload.new.data
          if (!incoming) return
          const incomingJson = JSON.stringify(incoming)
          if (incomingJson === lastSyncedJson.current) return // echo of our own save
          lastSyncedJson.current = incomingJson
          setState(incoming)
        }
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  // Debounced save, same 250ms debounce as the original.
  useEffect(() => {
    if (!loaded) return
    const json = JSON.stringify(state)
    if (json === lastSyncedJson.current) return
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      lastSyncedJson.current = json
      const { error } = await supabase
        .from('tournament_state')
        .upsert({ id: TOURNAMENT_ROW_ID, data: state, updated_at: new Date().toISOString() })
      if (error) console.error('Failed to save tournament state', error)
    }, 250)
    return () => clearTimeout(saveTimer.current)
  }, [state, loaded])

  // `update(draft => { ...mutate draft... })` — mirrors the original
  // mutate-then-render pattern without breaking React's immutability rules.
  const update = useCallback((mutator) => {
    setState((prev) => {
      const draft = cloneState(prev)
      mutator(draft)
      return draft
    })
  }, [])

  return { state, loaded, update }
}
