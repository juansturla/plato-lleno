import { createContext, useContext, useEffect, useState } from 'react'
import type { Profile, Role } from './types'
import { supabase } from './supabase'

export type Session = { loading: boolean; profile: Profile | null }
export const SessionContext = createContext<Session>({ loading: true, profile: null })
/** The signed-in user's profile (role included), anywhere in the app. */
export const useSession = () => useContext(SessionContext)

/** Used once, in App. */
export function useLoadSession(): Session {
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [session, setSession] = useState<Session>({ loading: true, profile: null })

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setUserId(s?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (userId === undefined) return
    if (userId === null) { setSession({ loading: false, profile: null }); return }
    let stale = false
    setSession({ loading: true, profile: null })
    supabase.from('profiles').select('id, role, name').eq('id', userId).maybeSingle().then(({ data }) => {
      if (!stale) setSession({ loading: false, profile: data })
    })
    return () => { stale = true }
  }, [userId])

  return session
}

export const signIn = (email: string, password: string) => supabase.auth.signInWithPassword({ email, password })
export const signUp = (email: string, password: string, name: string, role: Role) =>
  supabase.auth.signUp({ email, password, options: { data: { name, role } } })
export const signOut = () => supabase.auth.signOut()
