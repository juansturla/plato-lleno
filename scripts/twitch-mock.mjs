// A fake Twitch, for trying shelters' live streams locally without a Twitch app. Never used in production.
// It does what our functions need: sign-in, tokens, users, streams and EventSub webhooks, signed like Twitch's.
//
//   npm run twitch:mock      listens on http://127.0.0.1:54398
//
// The Edge Functions reach it as http://host.docker.internal:54398 (supabase/functions/.env.example).
// Signing in is automatic: /oauth2/authorize sends the shelter straight back, as channel refugio_tv_<n>.
// POST /test/live/<user id> and /test/offline/<user id> make a channel go live or offline.
import { createHmac, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const PORT = 54398
let nextUser = 7000
const tokens = new Map() // user token -> user id
const live = new Set() // user ids
const subscriptions = [] // { id, type, broadcaster, callback, secret }

const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
const redirect = (res, to) => { res.writeHead(302, { location: to }); res.end() }
const read = (req) => new Promise((resolve) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => resolve(b)) })
const bearer = (req) => (req.headers.authorization ?? '').replace(/^Bearer /, '')

/** Posts to a subscription's callback the way Twitch does, signed with the subscription's secret. */
async function send(sub, type, payload) {
  const id = randomUUID()
  const timestamp = new Date().toISOString()
  const body = JSON.stringify({ subscription: { id: sub.id, type: sub.type, version: '1', condition: { broadcaster_user_id: sub.broadcaster } }, ...payload })
  const signature = 'sha256=' + createHmac('sha256', sub.secret).update(id + timestamp + body).digest('hex')
  const response = await fetch(sub.callback, {
    method: 'POST', body,
    headers: {
      'content-type': 'application/json', 'twitch-eventsub-message-id': id, 'twitch-eventsub-message-timestamp': timestamp,
      'twitch-eventsub-message-signature': signature, 'twitch-eventsub-message-type': type,
    },
  })
  return { status: response.status, text: await response.text() }
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
  const path = url.pathname
  try {
    if (req.method === 'GET' && path === '/oauth2/authorize') {
      const to = new URL(url.searchParams.get('redirect_uri'))
      to.searchParams.set('code', `TW-CODE-${nextUser++}`)
      to.searchParams.set('state', url.searchParams.get('state') ?? '')
      return redirect(res, to.toString())
    }
    if (req.method === 'POST' && path === '/oauth2/token') {
      const form = new URLSearchParams(await read(req))
      if (form.get('grant_type') === 'client_credentials') return json(res, 200, { access_token: 'TW-APP', expires_in: 5000000 })
      if (form.get('grant_type') === 'authorization_code') {
        const token = `TW-USER-${randomUUID()}`
        tokens.set(token, form.get('code').replace('TW-CODE-', ''))
        return json(res, 200, { access_token: token, expires_in: 14000 })
      }
      return json(res, 400, { message: 'invalid grant' })
    }
    if (req.method === 'POST' && path === '/oauth2/revoke') {
      tokens.delete(new URLSearchParams(await read(req)).get('token'))
      res.writeHead(200); return res.end()
    }
    if (req.method === 'GET' && path === '/helix/users') {
      const id = tokens.get(bearer(req))
      if (!id) return json(res, 401, { message: 'invalid token' })
      return json(res, 200, { data: [{ id, login: `refugio_tv_${id}`, display_name: `Refugio_TV_${id}` }] })
    }
    if (req.method === 'GET' && path === '/helix/streams') {
      const id = url.searchParams.get('user_id')
      return json(res, 200, { data: live.has(id) ? [{ user_id: id, type: 'live' }] : [] })
    }
    if (req.method === 'POST' && path === '/helix/eventsub/subscriptions') {
      if (bearer(req) !== 'TW-APP') return json(res, 401, { message: 'app token needed' })
      const body = JSON.parse(await read(req))
      const sub = { id: randomUUID(), type: body.type, broadcaster: body.condition.broadcaster_user_id, callback: body.transport.callback, secret: body.transport.secret }
      if (subscriptions.some((s) => s.type === sub.type && s.broadcaster === sub.broadcaster)) return json(res, 409, { message: 'subscription already exists' })
      // Like Twitch: the subscription works only once the callback answers the challenge.
      const challenge = randomUUID()
      const answer = await send(sub, 'webhook_callback_verification', { challenge })
      if (answer.status !== 200 || answer.text !== challenge) return json(res, 400, { message: `callback failed verification: ${answer.status}` })
      subscriptions.push(sub)
      return json(res, 202, { data: [{ id: sub.id, status: 'enabled', type: sub.type }] })
    }
    const test = path.match(/^\/test\/(live|offline)\/(\d+)$/)
    if (req.method === 'POST' && test) {
      const [, what, id] = test
      if (what === 'live') live.add(id); else live.delete(id)
      const type = what === 'live' ? 'stream.online' : 'stream.offline'
      const results = []
      for (const sub of subscriptions.filter((s) => s.type === type && s.broadcaster === id)) {
        results.push(await send(sub, 'notification', { event: { broadcaster_user_id: id, broadcaster_user_login: `refugio_tv_${id}`, ...(what === 'live' ? { type: 'live' } : {}) } }))
      }
      return json(res, 200, { sent: results })
    }
    json(res, 404, { message: `no fake for ${req.method} ${path}` })
  } catch (e) {
    json(res, 500, { message: String(e) })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`fake Twitch on http://127.0.0.1:${PORT}`))
