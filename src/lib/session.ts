import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { byRole, type Profiles } from './profiles'
import type { Profile, Role } from './types'
import { authLinkDone, supabase } from './supabase'

/** none: not an admin. needs_mfa: an admin who hasn't confirmed with their authenticator app in this session. */
export type AdminStatus = 'none' | 'needs_mfa' | 'ok'

/**
 * `profiles` has the signed-in user's shelter and adopter profiles; one login can hold both.
 * `anonymous`: a visitor who applied without an account (a Supabase anonymous session); they can save it with an email.
 */
export type Session = {
  loading: boolean; signedIn: boolean; anonymous: boolean; email: string | null
  profiles: Profiles; admin: AdminStatus; reload: () => Promise<void>
}

const NONE: Profiles = { shelter: null, adopter: null }
export const SessionContext = createContext<Session>({
  loading: true, signedIn: false, anonymous: false, email: null, profiles: NONE, admin: 'none', reload: async () => {},
})
export const useSession = () => useContext(SessionContext)

/** Used once, in App. */
export function useLoadSession(): Session {
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [account, setAccount] = useState({ anonymous: false, email: null as string | null })
  const [loaded, setLoaded] = useState<{ userId: string; profiles: Profiles; admin: AdminStatus }>()
  const [linkDone, setLinkDone] = useState(false)
  useEffect(() => { void authLinkDone.then(() => setLinkDone(true)) }, [])

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setUserId(s?.user.id ?? null)
      setAccount({ anonymous: !!s?.user.is_anonymous, email: s?.user.email || null })
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // Reads the user from the client, not from state: a caller may hold a reload
  // from before a sign-in (an anonymous visitor's first application).
  const reload = useCallback(async () => {
    const id = (await supabase.auth.getSession()).data.session?.user.id
    if (!id) return
    const [profiles, admin] = await Promise.all([
      supabase.from('profiles').select('id, role, name').eq('id', id),
      supabase.rpc('my_admin_status'),
    ])
    setLoaded({ userId: id, profiles: byRole((profiles.data ?? []) as Profile[]), admin: (admin.data as AdminStatus | null) ?? 'none' })
  }, [])
  useEffect(() => { void reload() }, [reload, userId]) // again on each sign-in or sign-out

  const mine = userId && loaded?.userId === userId ? loaded : null
  return {
    loading: !linkDone || userId === undefined || (!!userId && !mine), signedIn: !!userId, ...account,
    profiles: mine?.profiles ?? NONE, admin: mine?.admin ?? 'none', reload,
  }
}

/** Adds a profile to the account that is signed in. */
export const createProfile = (role: Role, name: string) => supabase.from('profiles').insert({ role, name })
export const signIn = (email: string, password: string) => supabase.auth.signInWithPassword({ email, password })
export const signUp = (email: string, password: string, name: string, role: Role) =>
  supabase.auth.signUp({ email, password, options: { data: { name, role } } })
export const signOut = () => supabase.auth.signOut()

/** A visitor applying for the first time gets an anonymous session: no account screen. */
export const signInAnonymously = () => supabase.auth.signInAnonymously()
/** A one-time sign-in link by email. With `create: false`, only for an account that already exists. */
export const sendSignInLink = (email: string, create: boolean) =>
  supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: create, emailRedirectTo: `${window.location.origin}/` } })
