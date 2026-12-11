import { describe, expect, it } from 'vitest'
import { authLinkFrom } from './authLink'

describe('authLinkFrom', () => {
  it('reads a password reset link, and opens the new password page', () => {
    expect(authLinkFrom('?token_hash=abc&type=recovery')).toEqual({ tokenHash: 'abc', type: 'recovery', next: '#/password' })
  })
  it('sends an adopter signing in by link to their applications', () => {
    expect(authLinkFrom('?token_hash=abc&type=email')).toEqual({ tokenHash: 'abc', type: 'email', next: '#/me' })
    expect(authLinkFrom('?token_hash=abc&type=email_change')).toEqual({ tokenHash: 'abc', type: 'email_change', next: '#/me' })
  })
  it('sends a confirmed shelter account to its sign-in, which takes it on to its dashboard', () => {
    expect(authLinkFrom('?token_hash=abc&type=signup')).toEqual({ tokenHash: 'abc', type: 'signup', next: '#/login/shelter' })
  })
  it('ignores anything else', () => {
    expect(authLinkFrom('')).toBeNull()
    expect(authLinkFrom('?code=xyz')).toBeNull()
    expect(authLinkFrom('?token_hash=abc')).toBeNull()
    expect(authLinkFrom('?token_hash=&type=recovery')).toBeNull()
    expect(authLinkFrom('?token_hash=abc&type=invite')).toBeNull()
    expect(authLinkFrom('?token_hash=abc&type=toString')).toBeNull()
  })
})
