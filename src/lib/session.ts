import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { byRole, type Profiles } from './profiles'
import type { Profile, Role } from './types'
import { supabase } from './supabase'

/** `profiles` has the signed-in user's shelter and adopter profiles; one login can hold both. */
export type Session = { loading: boolean; signedIn: boolean; profiles: Profiles; reload: () => Promise<void> }

const NONE: Profiles = { shelter: null, adopter: null }
export const SessionContext = createContext<Session>({ loading: true, signedIn: false, profiles: NONE, reload: async () => {} })
export const useSession = () => useContext(SessionContext)

/** Used once, in App. */
export function useLoadSession(): Session {
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [loaded, setLoaded] = useState<{ userId: string; profiles: Profiles }>()

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setUserId(s?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  const reload = useCallback(async () => {
    if (!userId) return
    const { data } = await supabase.from('profiles').select('id, role, name').eq('id', userId)
    setLoaded({ userId, profiles: byRole((data ?? []) as Profile[]) })
  }, [userId])
  useEffect(() => { void reload() }, [reload])

  const mine = userId && loaded?.userId === userId ? loaded.profiles : null
  return { loading: userId === undefined || (!!userId && !mine), signedIn: !!userId, profiles: mine ?? NONE, reload }
}

/** Adds a profile to the account that is signed in. */
export const createProfile = (role: Role, name: string) => supabase.from('profiles').insert({ role, name })
export const signIn = (email: string, password: string) => supabase.auth.signInWithPassword({ email, password })
export const signUp = (email: string, password: string, name: string, role: Role) =>
  supabase.auth.signUp({ email, password, options: { data: { name, role } } })
export const signOut = () => supabase.auth.signOut()
