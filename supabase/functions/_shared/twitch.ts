// Twitch, the pure parts: the sign-in link, EventSub subscriptions and their signed webhooks.
// Imported by the Edge Functions (Deno) and by the tests (vitest): only Web APIs here.

const MAX_AGE_MS = 10 * 60 * 1000

/**
 * An EventSub message is genuine when Twitch-Eventsub-Message-Signature is "sha256=" + the HMAC-SHA256, with our
 * subscription secret, of message id + timestamp + raw body. Older than 10 minutes counts as a replay.
 */
export async function verifyTwitchSignature({ id, timestamp, body, signature, secret, now = new Date() }: {
  id: string | null; timestamp: string | null; body: string; signature: string | null; secret: string; now?: Date
}): Promise<boolean> {
  if (!id || !timestamp || !signature || !secret) return false
  const sent = Date.parse(timestamp)
  if (Number.isNaN(sent) || Math.abs(now.getTime() - sent) > MAX_AGE_MS) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(id + timestamp + body)))
  const expected = 'sha256=' + Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')
  if (expected.length !== signature.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i)
  return diff === 0
}

export type TwitchEvent = { kind: 'challenge'; challenge: string } | { kind: 'live'; broadcaster: string; live: boolean } | { kind: 'ignore' }

type Message = {
  challenge?: string
  subscription?: { type?: string; condition?: { broadcaster_user_id?: string } }
  event?: { broadcaster_user_id?: string; type?: string }
}

/** What a webhook message means for us, by its Twitch-Eventsub-Message-Type. */
export function readEvent(messageType: string | null, message: Message | null): TwitchEvent {
  const type = message?.subscription?.type
  if (messageType === 'webhook_callback_verification' && typeof message?.challenge === 'string') {
    return { kind: 'challenge', challenge: message.challenge }
  }
  if (messageType === 'revocation') {
    const broadcaster = message?.subscription?.condition?.broadcaster_user_id
    return broadcaster ? { kind: 'live', broadcaster, live: false } : { kind: 'ignore' }
  }
  const broadcaster = message?.event?.broadcaster_user_id
  if (messageType !== 'notification' || !broadcaster) return { kind: 'ignore' }
  if (type === 'stream.online') return message?.event?.type === 'live' ? { kind: 'live', broadcaster, live: true } : { kind: 'ignore' }
  if (type === 'stream.offline') return { kind: 'live', broadcaster, live: false }
  return { kind: 'ignore' }
}

/** A webhook subscription to one channel going live or offline. */
export function eventSubBody(type: 'stream.online' | 'stream.offline', broadcasterId: string, functionsUrl: string, secret: string) {
  return {
    type, version: '1', condition: { broadcaster_user_id: broadcasterId },
    transport: { method: 'webhook', callback: `${functionsUrl.replace(/\/+$/, '')}/twitch-webhook`, secret },
  }
}

/** Twitch sign-in with no scopes: it proves whose channel it is and grants nothing else. */
export function twitchAuthorizeUrl({ authUrl, clientId, state, redirectUri }: { authUrl: string; clientId: string; state: string; redirectUri: string }) {
  const url = new URL('/oauth2/authorize', authUrl)
  url.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: '', state, force_verify: 'true',
  }).toString()
  return url.toString()
}
