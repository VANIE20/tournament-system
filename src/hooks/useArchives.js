import { useCallback, useEffect, useState } from 'react'
import { supabase, TOURNAMENT_ID } from '../lib/supabaseClient'

// Reads permanent tournament_archives rows (see add_tournament_history.sql)
// — the actual history of past tournaments/champions, as opposed to
// getChampion(state) which only ever reflects the current one.
export function useArchives() {
  const [archives, setArchives] = useState([])
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('tournament_archives')
      .select('*')
      .eq('tournament_id', TOURNAMENT_ID)
      .order('archived_at', { ascending: false })
    if (error) console.error('Failed to load tournament archives', error)
    setArchives(
      (data || []).map((r) => ({
        id: r.id,
        name: r.name,
        format: r.format,
        championTeamId: r.champion_team_id,
        championTeamName: r.champion_team_name,
        teamCount: r.team_count,
        archivedAt: r.archived_at,
      }))
    )
    setLoaded(true)
  }, [])

  useEffect(() => {
    load()
    const channel = supabase
      .channel('archives_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tournament_archives', filter: `tournament_id=eq.${TOURNAMENT_ID}` },
        () => load()
      )
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [load])

  return { archives, loaded }
}