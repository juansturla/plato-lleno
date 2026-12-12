// Renews the shelters' Mercado Pago tokens before they expire (they last 180 days). The database's cron job calls it daily.
import { database, MpError, mpToken, SECRET } from '../_shared/payments-env.ts'

Deno.serve(async (request) => {
  const secret = SECRET()
  if (!secret || request.headers.get('x-payments-secret') !== secret) return new Response('forbidden', { status: 403 })
  const db = database()
  const { data, error } = await db.rpc('pay_due_refresh', { p_secret: secret })
  if (error) return new Response(error.message, { status: 500 })
  let renewed = 0
  let broken = 0
  for (const { shelter_id, refresh_token } of (data ?? []) as { shelter_id: string; refresh_token: string }[]) {
    try {
      const tokens = await mpToken({ grant_type: 'refresh_token', refresh_token })
      const saved = await db.rpc('pay_store_tokens', {
        p_secret: secret, p_shelter_id: shelter_id, p_access: tokens.access_token, p_refresh: tokens.refresh_token, p_expires_in: tokens.expires_in,
      })
      if (!saved.error) renewed++
    } catch (e) {
      // A refused grant won't work tomorrow either: the shelter has to reconnect. Anything else is tried again tomorrow.
      if (e instanceof MpError && e.revoked) {
        await db.rpc('pay_mark_broken', { p_secret: secret, p_shelter_id: shelter_id })
        broken++
      }
    }
  }
  return Response.json({ due: data?.length ?? 0, renewed, broken })
})
