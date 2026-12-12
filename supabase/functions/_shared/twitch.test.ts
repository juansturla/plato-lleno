import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { eventSubBody, readEvent, twitchAuthorizeUrl, verifyTwitchSignature } from './twitch.ts'

const secret = 'local-twitch-eventsub-secret'
const sign = (id: string, ts: string, body: string) => 'sha256=' + createHmac('sha256', secret).update(id + ts + body).digest('hex')
const now = new Date('2026-12-12T15:00:00Z')

describe('verifyTwitchSignature', () => {
  const body = '{"a":1}'
  const ts = '2026-12-12T14:59:00Z'
  it('accepts a message signed with our secret', async () =>
    expect(await verifyTwitchSignature({ id: 'm1', timestamp: ts, body, signature: sign('m1', ts, body), secret, now })).toBe(true))
  it('refuses another body, signature or secret', async () => {
    expect(await verifyTwitchSignature({ id: 'm1', timestamp: ts, body: '{"a":2}', signature: sign('m1', ts, body), secret, now })).toBe(false)
    expect(await verifyTwitchSignature({ id: 'm1', timestamp: ts, body, signature: 'sha256=00', secret, now })).toBe(false)
    expect(await verifyTwitchSignature({ id: 'm1', timestamp: ts, body, signature: sign('m1', ts, body), secret: '', now })).toBe(false)
    expect(await verifyTwitchSignature({ id: 'm1', timestamp: ts, body, signature: null, secret, now })).toBe(false)
  })
  it('refuses a message older than 10 minutes, a replay', async () => {
    const old = '2026-12-12T14:49:00Z'
    expect(await verifyTwitchSignature({ id: 'm1', timestamp: old, body, signature: sign('m1', old, body), secret, now })).toBe(false)
  })
})

describe('readEvent', () => {
  it('answers the verification challenge', () =>
    expect(readEvent('webhook_callback_verification', { challenge: 'abc', subscription: { type: 'stream.online' } }))
      .toEqual({ kind: 'challenge', challenge: 'abc' }))
  it('reads a stream going live or offline', () => {
    expect(readEvent('notification', { subscription: { type: 'stream.online' }, event: { broadcaster_user_id: '42', type: 'live' } }))
      .toEqual({ kind: 'live', broadcaster: '42', live: true })
    expect(readEvent('notification', { subscription: { type: 'stream.offline' }, event: { broadcaster_user_id: '42' } }))
      .toEqual({ kind: 'live', broadcaster: '42', live: false })
  })
  it('counts a revoked subscription as offline', () =>
    expect(readEvent('revocation', { subscription: { type: 'stream.online', condition: { broadcaster_user_id: '42' } } }))
      .toEqual({ kind: 'live', broadcaster: '42', live: false }))
  it('ignores reruns and anything else', () => {
    expect(readEvent('notification', { subscription: { type: 'stream.online' }, event: { broadcaster_user_id: '42', type: 'rerun' } }))
      .toEqual({ kind: 'ignore' })
    expect(readEvent('notification', { subscription: { type: 'channel.follow' }, event: {} })).toEqual({ kind: 'ignore' })
    expect(readEvent(null, null)).toEqual({ kind: 'ignore' })
  })
})

describe('eventSubBody', () => {
  it('subscribes to a channel going live, by webhook', () =>
    expect(eventSubBody('stream.online', '42', 'https://x.supabase.co/functions/v1/', secret)).toEqual({
      type: 'stream.online', version: '1', condition: { broadcaster_user_id: '42' },
      transport: { method: 'webhook', callback: 'https://x.supabase.co/functions/v1/twitch-webhook', secret },
    }))
})

describe('twitchAuthorizeUrl', () => {
  it('asks for no permissions: signing in proves the channel is the shelter’s', () => {
    const url = new URL(twitchAuthorizeUrl({ authUrl: 'https://id.twitch.tv', clientId: 'c', state: 's', redirectUri: 'https://x/fn/twitch-connect' }))
    expect(url.origin + url.pathname).toBe('https://id.twitch.tv/oauth2/authorize')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'c', redirect_uri: 'https://x/fn/twitch-connect', response_type: 'code', scope: '', state: 's', force_verify: 'true',
    })
  })
})
