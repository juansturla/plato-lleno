import type { Role } from '../../lib/types'

const KEY = 'afterLogin'

/** Remember the page to come back to after signing in. Storage can be blocked, so failing is fine. */
export function saveAfterLogin(hash: string) {
  try { sessionStorage.setItem(KEY, hash) } catch { /* they land on the gallery instead */ }
}

export function takeAfterLogin(): string | null {
  try {
    const hash = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return hash?.startsWith('#/') && !hash.startsWith('#/login') ? hash : null
  } catch {
    return null
  }
}

/** Where a person goes right after signing in. Uses up the remembered page. */
export function homeFor(role: Role): string {
  const saved = takeAfterLogin()
  return role === 'shelter' ? '#/shelter' : saved ?? '#/'
}
