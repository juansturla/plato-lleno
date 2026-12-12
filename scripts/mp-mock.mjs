// A fake Mercado Pago, for trying donations locally without an account. Never used in production.
// It does what our functions need: OAuth (authorization and tokens), checkouts, payments, signed webhooks and refunds.
//
//   npm run mp:mock      listens on http://127.0.0.1:54399
//
// The Edge Functions reach it as http://host.docker.internal:54399 (supabase/functions/.env.example).
// Authorizing is automatic: /authorization sends the shelter straight back, as if it had accepted.
// The checkout page has "Pagar" and "Cancelar". POST /test/refund/<payment id> refunds a payment.
// POST /test/revoke/<user id> acts as if the shelter removed the site's access in Mercado Pago: its tokens stop working.
import { createHmac, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const PORT = 54399
const PUBLIC = `http://127.0.0.1:${PORT}`
const WEBHOOK_SECRET = process.env.MP_WEBHOOK_SECRET ?? 'local-webhook-secret'

const users = new Map() // access token -> user id
const revoked = new Set() // user ids
const preferences = new Map()
const payments = new Map()
let nextUser = 5000
let nextPayment = 900000

const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
const redirect = (res, to) => { res.writeHead(302, { location: to }); res.end() }
const bodyOf = (req) => new Promise((resolve) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => resolve(b ? JSON.parse(b) : {})) })
const userOf = (req) => users.get((req.headers.authorization ?? '').replace(/^Bearer /, ''))

function tokensFor(userId) {
  const access = `TEST-ACCESS-${randomUUID()}`
  users.set(access, userId)
  return { access_token: access, refresh_token: `TEST-REFRESH-${userId}-${randomUUID()}`, user_id: userId, expires_in: 15552000 }
}

/** Calls the notification URL the way Mercado Pago does, signed with the webhook secret. */
async function notify(payment) {
  const preference = preferences.get(payment.preference_id)
  const ts = String(Date.now())
  const requestId = randomUUID()
  const signature = createHmac('sha256', WEBHOOK_SECRET).update(`id:${payment.id};request-id:${requestId};ts:${ts};`).digest('hex')
  const url = `${preference.notification_url}?data.id=${payment.id}&type=payment`
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-signature': `ts=${ts},v1=${signature}`, 'x-request-id': requestId },
    body: JSON.stringify({ type: 'payment', action: 'payment.updated', data: { id: String(payment.id) }, user_id: payment.collector_id }),
  })
  console.log(`webhook ${payment.id} ${payment.status} -> ${response.status} ${await response.text()}`)
}

const page = (preference) => `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width">
<body style="font-family:system-ui;max-width:420px;margin:40px auto;padding:0 16px">
<p style="color:#666">Mercado Pago (simulado, local)</p>
<h1 style="font-size:22px">${preference.items[0].title}</h1>
<p style="font-size:28px;font-weight:700">$ ${preference.items[0].unit_price}</p>
<p style="color:#666">Comisión del sitio: $ ${preference.marketplace_fee}</p>
<p><a href="/checkout/${preference.id}/pay" style="display:block;background:#009ee3;color:#fff;padding:14px;border-radius:8px;text-align:center;text-decoration:none">Pagar</a></p>
<p><a href="${preference.back_urls.failure}">Cancelar</a></p></body></html>`

createServer(async (req, res) => {
  const url = new URL(req.url, PUBLIC)
  const path = url.pathname
  try {
    if (path === '/favicon.ico') { res.writeHead(204); return res.end() }
    if (req.method === 'GET' && path === '/authorization') {
      const to = new URL(url.searchParams.get('redirect_uri'))
      to.searchParams.set('code', `TEST-CODE-${nextUser++}`)
      to.searchParams.set('state', url.searchParams.get('state') ?? '')
      return redirect(res, to.toString())
    }
    if (req.method === 'POST' && path === '/oauth/token') {
      const body = await bodyOf(req)
      if (body.grant_type === 'authorization_code') {
        const userId = Number(body.code.replace('TEST-CODE-', ''))
        revoked.delete(userId)
        return json(res, 200, tokensFor(userId))
      }
      const refreshed = Number(String(body.refresh_token ?? '').split('-')[2])
      if (body.grant_type === 'refresh_token' && refreshed && !revoked.has(refreshed)) return json(res, 200, tokensFor(refreshed))
      return json(res, 400, { error: 'invalid_grant' })
    }
    if (req.method === 'POST' && path === '/checkout/preferences') {
      const collector = userOf(req)
      if (!collector) return json(res, 401, { message: 'invalid token' })
      const preference = { ...(await bodyOf(req)), id: `PREF-${randomUUID()}`, collector_id: collector }
      preferences.set(preference.id, preference)
      return json(res, 201, { id: preference.id, init_point: `${PUBLIC}/checkout/${preference.id}` })
    }
    const checkout = path.match(/^\/checkout\/([^/]+)(\/pay)?$/)
    if (req.method === 'GET' && checkout) {
      const preference = preferences.get(checkout[1])
      if (!preference) return json(res, 404, { message: 'not found' })
      if (!checkout[2]) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page(preference)) }
      const payment = {
        id: nextPayment++, status: 'approved', preference_id: preference.id, external_reference: preference.external_reference,
        transaction_amount: preference.items[0].unit_price, marketplace_fee: preference.marketplace_fee, collector_id: preference.collector_id,
      }
      payments.set(payment.id, payment)
      await notify(payment)
      return redirect(res, preference.back_urls.success)
    }
    const read = path.match(/^\/v1\/payments\/(\d+)$/)
    if (req.method === 'GET' && read) {
      const payment = payments.get(Number(read[1]))
      if (!payment || payment.collector_id !== userOf(req)) return json(res, 404, { message: 'not found' })
      return json(res, 200, payment)
    }
    const refund = path.match(/^\/test\/refund\/(\d+)$/)
    if (req.method === 'POST' && refund) {
      const payment = payments.get(Number(refund[1]))
      if (!payment) return json(res, 404, { message: 'not found' })
      payment.status = 'refunded'
      await notify(payment)
      return json(res, 200, payment)
    }
    const revoke = path.match(/^\/test\/revoke\/(\d+)$/)
    if (req.method === 'POST' && revoke) {
      const userId = Number(revoke[1])
      revoked.add(userId)
      for (const [token, user] of users) if (user === userId) users.delete(token)
      return json(res, 200, { revoked: userId })
    }
    json(res, 404, { message: `no fake for ${req.method} ${path}` })
  } catch (e) {
    json(res, 500, { message: String(e) })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`fake Mercado Pago on ${PUBLIC}`))
