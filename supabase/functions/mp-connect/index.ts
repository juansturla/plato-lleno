// Connects a shelter's Mercado Pago account (OAuth).
//   GET ?start=<state>          from the dashboard (start_mp_connect): sends the shelter to Mercado Pago to authorize.
//   GET ?code=…&state=<state>   Mercado Pago comes back: stores the tokens, then returns to the dashboard.
import { authorizeUrl } from '../_shared/mercadopago.ts'
import { database, env, FUNCTIONS_URL, MP_AUTH, mpToken, SECRET } from '../_shared/payments-env.ts'

const back = (result: string) => Response.redirect(`${env('SITE_URL').replace(/\/+$/, '')}/#/shelter?mp=${result}`, 302)

Deno.serve(async (request) => {
  const params = new URL(request.url).searchParams
  const redirectUri = `${FUNCTIONS_URL()}/mp-connect`
  const start = params.get('start')
  if (start) return Response.redirect(authorizeUrl({ authUrl: MP_AUTH(), clientId: env('MP_CLIENT_ID'), state: start, redirectUri }), 302)

  const code = params.get('code')
  const state = params.get('state')
  if (!code || !state) return back('cancelled')
  try {
    const tokens = await mpToken({ grant_type: 'authorization_code', code, redirect_uri: redirectUri })
    const { error } = await database().rpc('pay_finish_connect', {
      p_secret: SECRET(), p_state: state, p_mp_user_id: String(tokens.user_id),
      p_access: tokens.access_token, p_refresh: tokens.refresh_token, p_expires_in: tokens.expires_in,
    })
    if (error) return back(error.message === 'account_in_use' ? 'in_use' : 'failed')
    return back('ok')
  } catch {
    return back('failed')
  }
})
