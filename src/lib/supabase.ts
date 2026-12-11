import { createClient } from '@supabase/supabase-js'
import { authLinkFrom } from './authLink'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string
if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY in .env.local')

/** This visit is a return from Google or GitHub. Read before the client removes ?code= from the URL. */
export const cameFromOAuth = new URLSearchParams(window.location.search).has('code')

// PKCE returns in the query (?code=), because the URL hash is ours, for routing.
export const supabase = createClient(url, key, { auth: { flowType: 'pkce' } })

/**
 * A link from one of our auth emails (reset, sign-in, confirmation): open its page and sign in with it.
 * Resolves when that is done, or when there is no link. The session counts as loading until then.
 */
export const authLinkDone: Promise<void> = (async () => {
  const link = authLinkFrom(window.location.search)
  if (!link) return
  window.history.replaceState(null, '', window.location.pathname + link.next)
  // A used or old link only fails to sign in, and the page says so.
  try { await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type }) } catch { /* offline: same */ }
})()

export const loadAuthSettings = (): Promise<unknown> =>
  fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } }).then((r) => r.json())
