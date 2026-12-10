import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string
if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY in .env.local')

/** This visit is a return from Google or GitHub. Read before the client removes ?code= from the URL. */
export const cameFromOAuth = new URLSearchParams(window.location.search).has('code')

// PKCE returns in the query (?code=), because the URL hash is ours, for routing.
export const supabase = createClient(url, key, { auth: { flowType: 'pkce' } })

export const loadAuthSettings = (): Promise<unknown> =>
  fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } }).then((r) => r.json())
