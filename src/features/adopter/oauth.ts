import type { Role } from '../../lib/types'

const PROVIDERS = ['google', 'github'] as const
export type Provider = (typeof PROVIDERS)[number]

/** From Supabase's public auth settings: a button only shows once its provider is switched on. */
export function enabledProviders(settings: unknown): Provider[] {
  const external = (settings as { external?: Record<string, unknown> } | null)?.external
  return PROVIDERS.filter((p) => external?.[p] === true)
}

export function displayName(meta: Record<string, unknown> | undefined, email: string | undefined): string {
  const candidates = [meta?.full_name, meta?.name, meta?.user_name, email?.split('@')[0]]
  const name = candidates.map((c) => (typeof c === 'string' ? c.trim() : '')).find(Boolean)
  return (name ?? 'Sin nombre').slice(0, 80)
}

const KEY = 'oauthRole'

/** Which side they were on, kept while they visit Google or GitHub. */
export function saveOAuthRole(role: Role) {
  try { sessionStorage.setItem(KEY, role) } catch { /* they choose a side when they come back */ }
}

export function takeOAuthRole(): Role | null {
  try {
    const role = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return role === 'shelter' || role === 'adopter' ? role : null
  } catch {
    return null
  }
}
