// The donate button: records a pending donation and creates the checkout on the shelter's Mercado Pago account.
// Answers { url } to send the donor to. No sign-in needed.
import { donationInput, preferenceBody } from '../_shared/mercadopago.ts'
import { database, env, FUNCTIONS_URL, MP_API, SECRET } from '../_shared/payments-env.ts'

const cors = () => ({
  'access-control-allow-origin': new URL(env('SITE_URL')).origin,
  'access-control-allow-headers': 'content-type, authorization, apikey, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
})
const answer = (status: number, body: unknown) => Response.json(body, { status, headers: cors() })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors() })
  if (request.method !== 'POST') return answer(405, { error: 'method' })
  const input = donationInput(await request.json().catch(() => null))
  if (!input) return answer(400, { error: 'bad_input' })

  const { data, error } = await database().rpc('pay_new_donation', {
    p_secret: SECRET(), p_shelter_id: input.shelter_id, p_pet_id: input.pet_id, p_amount: input.amount,
    p_purpose: input.purpose, p_donor_name: input.donor_name,
  })
  if (error) return answer(error.message === 'not_accepting' ? 409 : 400, { error: error.message })
  const donation = data as { donation_id: string; fee_amount: number; shelter: string; pet: string | null; access_token: string }

  const response = await fetch(`${MP_API()}/checkout/preferences`, {
    method: 'POST',
    headers: { authorization: `Bearer ${donation.access_token}`, 'content-type': 'application/json', 'x-idempotency-key': donation.donation_id },
    body: JSON.stringify(preferenceBody({
      donationId: donation.donation_id, amount: input.amount, fee: donation.fee_amount, purpose: input.purpose,
      shelter: donation.shelter, pet: donation.pet, siteUrl: env('SITE_URL'), functionsUrl: FUNCTIONS_URL(),
    })),
  })
  if (!response.ok) return answer(502, { error: 'checkout_failed' })
  const preference = await response.json() as { init_point: string }
  return answer(200, { url: preference.init_point })
})
