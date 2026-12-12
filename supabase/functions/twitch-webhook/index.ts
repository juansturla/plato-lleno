// Twitch's EventSub notifications: a shelter's channel went live or offline. Checks the signature on the raw body,
// answers Twitch's verification challenge, and records the change. Channels that aren't ours change nothing.
import { database, env } from '../_shared/payments-env.ts'
import { readEvent, verifyTwitchSignature } from '../_shared/twitch.ts'
import { TWITCH_SECRET } from '../_shared/twitch-env.ts'

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('method', { status: 405 })
  const body = await request.text()
  const h = (name: string) => request.headers.get(name)
  const genuine = await verifyTwitchSignature({
    id: h('twitch-eventsub-message-id'), timestamp: h('twitch-eventsub-message-timestamp'), body,
    signature: h('twitch-eventsub-message-signature'), secret: env('TWITCH_EVENTSUB_SECRET'),
  })
  if (!genuine) return new Response('bad signature', { status: 403 })

  const message = (() => { try { return JSON.parse(body) } catch { return null } })()
  const event = readEvent(h('twitch-eventsub-message-type'), message)
  if (event.kind === 'challenge') return new Response(event.challenge, { headers: { 'content-type': 'text/plain' } })
  if (event.kind === 'ignore') return new Response(null, { status: 204 })
  const { error } = await database().rpc('stream_set_live', { p_secret: TWITCH_SECRET(), p_twitch_user_id: event.broadcaster, p_live: event.live })
  return error ? new Response('not recorded', { status: 500 }) : new Response(null, { status: 204 })
})
