const KEY = 'mergeToken'

/**
 * The one-time token from start_merge, kept while the visitor opens the sign-in link for their existing account.
 * localStorage, not sessionStorage: the link may open in a new tab.
 */
export function saveMergeToken(token: string) {
  try { localStorage.setItem(KEY, token) } catch { /* the applications stay on this phone instead */ }
}

export function takeMergeToken(): string | null {
  try {
    const token = localStorage.getItem(KEY)
    localStorage.removeItem(KEY)
    return token
  } catch {
    return null
  }
}
