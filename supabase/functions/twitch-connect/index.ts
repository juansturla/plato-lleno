// Connects a shelter's Twitch channel. Signing in with Twitch, with no scopes, proves the channel is the shelter's;
// then the site subscribes to the channel going live or offline (EventSub), and forgets the shelter's token.
//   GET ?start=<state>          from the dashboard (start_twitch_connect): sends the shelter to Twitch to sign in.
//   GET ?code=…&state=<state>   Twitch comes back: links the channel, then returns to the dashboard.
import { database, env, FUNCTIONS_URL } from '../_shared/payments-env.ts'
import { eventSubBody, twitchAuthorizeUrl } from '../_shared/twitch.ts'
import { appToken, helix, revoke, TWITCH_AUTH, TWITCH_SECRET, userToken } from '../_shared/twitch-env.ts'

const back = (result: string) => Response.redirect(`${env('SITE_URL').replace(/\/+$/, '')}/#/shelter?twitch=${result}`, 302)

Deno.serve(async (request) => {
  const params = new URL(request.url).searchParams
  const redirectUri = `${FUNCTIONS_URL()}/twitch-connect`
  const start = params.get('start')
  if (start) return Response.redirect(twitchAuthorizeUrl({ authUrl: TWITCH_AUTH(), clientId: env('TWITCH_CLIENT_ID'), state: start, redirectUri }), 302)

  const code = params.get('code')
  const state = params.get('state')
  if (!code || !state) return back('cancelled')
  try {
    const user = await userToken(code, redirectUri)
    const me = await helix('/users', user)
    await revoke(user)
    if (!me.ok) return back('failed')
    const channel = ((await me.json()) as { data: { id: string; login: string }[] }).data[0]
    if (!channel) return back('failed')

    const app = await appToken()
    for (const type of ['stream.online', 'stream.offline'] as const) {
      const subscribed = await helix('/eventsub/subscriptions', app, {
        method: 'POST', body: JSON.stringify(eventSubBody(type, channel.id, FUNCTIONS_URL(), env('TWITCH_EVENTSUB_SECRET'))),
      })
      if (!subscribed.ok && subscribed.status !== 409) return back('failed') // 409: already subscribed, from an earlier connection
    }
    const streams = await helix(`/streams?user_id=${encodeURIComponent(channel.id)}`, app)
    const live = streams.ok && ((await streams.json()) as { data: { type: string }[] }).data.some((s) => s.type === 'live')

    const { error } = await database().rpc('stream_finish_connect', {
      p_secret: TWITCH_SECRET(), p_state: state, p_twitch_user_id: channel.id, p_login: channel.login, p_live: live,
    })
    if (error) return back(error.message === 'account_in_use' ? 'in_use' : 'failed')
    return back('ok')
  } catch {
    return back('failed')
  }
})
