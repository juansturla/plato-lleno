import { describe, expect, it } from 'vitest'
import { headersFile, securityHeaders } from './headers'

describe('securityHeaders', () => {
  const h = securityHeaders('https://abc.supabase.co/')
  const csp = h['Content-Security-Policy']

  it('lets the page talk only to itself and the Supabase project', () => {
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self';")
    expect(csp).toContain('connect-src \'self\' https://abc.supabase.co wss://abc.supabase.co')
    expect(csp).toContain("img-src 'self' data: blob: https://abc.supabase.co")
  })
  it('frames only Twitch’s player, for shelters’ live streams', () => {
    expect(csp).toContain('frame-src https://player.twitch.tv')
  })
  it('cannot be framed and sends no referrer elsewhere', () => {
    expect(csp).toContain("frame-ancestors 'none'")
    expect(h['X-Frame-Options']).toBe('DENY')
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(h['X-Content-Type-Options']).toBe('nosniff')
  })
  it('asks for HTTPS only when the site is served over it', () => {
    expect(h['Strict-Transport-Security']).toBe('max-age=31536000; includeSubDomains')
    expect(securityHeaders('http://127.0.0.1:54321', { https: false })['Strict-Transport-Security']).toBeUndefined()
  })
  it('allows a local Supabase over plain HTTP and WebSocket', () => {
    expect(securityHeaders('http://127.0.0.1:54321', { https: false })['Content-Security-Policy'])
      .toContain('connect-src \'self\' http://127.0.0.1:54321 ws://127.0.0.1:54321')
  })
})

describe('headersFile', () => {
  it('writes the headers for every path, in the _headers format of Netlify and Cloudflare Pages', () =>
    expect(headersFile({ A: '1', B: '2' })).toBe('/*\n  A: 1\n  B: 2\n'))
})
