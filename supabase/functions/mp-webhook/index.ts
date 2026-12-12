// Mercado Pago's payment notifications. Checks the signature, then asks Mercado Pago for the payment, with the token
// of the shelter that received it, and records its status. The notification's own body is never trusted.
import { verifySignature } from '../_shared/mercadopago.ts'
import { database, env, MP_API, SECRET } from '../_shared/payments-env.ts'

Deno.serve(async (request) => {
  const url = new URL(request.url)
  const body = await request.json().catch(() => ({})) as { type?: string; data?: { id?: string | number }; user_id?: string | number }
  const dataId = String(url.searchParams.get('data.id') ?? body.data?.id ?? '')
  const genuine = await verifySignature({
    header: request.headers.get('x-signature'), requestId: request.headers.get('x-request-id'), dataId, secret: env('MP_WEBHOOK_SECRET'),
  })
  if (!genuine) return new Response('bad signature', { status: 401 })
  if ((body.type ?? url.searchParams.get('type')) !== 'payment' || !dataId || body.user_id === undefined) return new Response('ignored')

  const db = database()
  const token = await db.rpc('pay_token_for', { p_secret: SECRET(), p_mp_user_id: String(body.user_id) })
  if (token.error || !token.data) return new Response('unknown account') // not one of ours: nothing to retry

  const response = await fetch(`${MP_API()}/v1/payments/${encodeURIComponent(dataId)}`, { headers: { authorization: `Bearer ${token.data}` } })
  if (!response.ok) return new Response('payment not found', { status: 502 }) // Mercado Pago retries
  const payment = await response.json() as { id: number | string; status: string; external_reference: string; transaction_amount: number }

  const { error } = await db.rpc('pay_update', {
    p_secret: SECRET(), p_donation_id: payment.external_reference, p_mp_payment_id: String(payment.id),
    p_mp_user_id: String(body.user_id), p_status: payment.status, p_amount: payment.transaction_amount,
  })
  return error ? new Response('not recorded', { status: 500 }) : new Response('ok')
})
