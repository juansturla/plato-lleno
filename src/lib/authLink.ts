// The links in our auth emails (supabase/templates) carry ?token_hash=…&type=…, which the site verifies itself.
// Unlike a PKCE ?code=, they work in any browser: a mail app often opens links in its own.

export type AuthLinkType = 'recovery' | 'email' | 'email_change' | 'signup'
export type AuthLink = { tokenHash: string; type: AuthLinkType; next: string }

/** Where each kind of link lands once verified. */
const NEXT: Record<AuthLinkType, string> = {
  recovery: '#/password',
  email: '#/me', // adopters sign in by link
  email_change: '#/me', // a visitor saving their applications
  signup: '#/login/shelter', // shelters sign up with a password
}

export function authLinkFrom(search: string): AuthLink | null {
  const params = new URLSearchParams(search)
  const tokenHash = params.get('token_hash')
  const type = params.get('type') as AuthLinkType | null
  if (!tokenHash || !type || !Object.hasOwn(NEXT, type)) return null
  return { tokenHash, type, next: NEXT[type] }
}
