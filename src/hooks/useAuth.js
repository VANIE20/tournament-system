import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

// A logged-in session IS admin here — there's only ever meant to be one
// account (created by you in the Supabase dashboard), and public sign-ups
// should be turned off in Supabase Auth settings. See README.
export function useAuth() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  return {
    session,
    isAdmin: !!session,
    loading,
    signOut: () => supabase.auth.signOut(),
  }
}
