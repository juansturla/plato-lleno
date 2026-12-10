import { beforeEach, describe, expect, it, vi } from 'vitest'
import { displayName, enabledProviders, saveOAuthRole, takeOAuthRole } from './oauth'

describe('enabledProviders', () => {
  it('lists only the ones switched on in Supabase, Google first', () => {
    expect(enabledProviders({ external: { github: true, google: true, email: true } })).toEqual(['google', 'github'])
    expect(enabledProviders({ external: { github: true, google: false } })).toEqual(['github'])
  })
  it('is empty when the answer makes no sense', () => {
    expect(enabledProviders(null)).toEqual([])
    expect(enabledProviders({ message: 'error' })).toEqual([])
  })
})

describe('displayName', () => {
  it('uses the name from Google or GitHub', () => {
    expect(displayName({ full_name: ' Ana Paz ' }, 'a@b.com')).toBe('Ana Paz')
    expect(displayName({ name: 'Ana' }, 'a@b.com')).toBe('Ana')
    expect(displayName({ user_name: 'anap' }, 'a@b.com')).toBe('anap')
  })
  it('falls back to the email, and always fits the database', () => {
    expect(displayName({}, 'ana@b.com')).toBe('ana')
    expect(displayName(undefined, undefined)).toBe('Sin nombre')
    expect(displayName({ full_name: 'x'.repeat(200) }, '')).toHaveLength(80)
  })
})

describe('the side someone was signing in to', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    })
  })
  it('is remembered once', () => {
    saveOAuthRole('shelter')
    expect(takeOAuthRole()).toBe('shelter')
    expect(takeOAuthRole()).toBeNull()
  })
  it('ignores anything that is not a role', () => {
    sessionStorage.setItem('oauthRole', 'admin')
    expect(takeOAuthRole()).toBeNull()
  })
})
