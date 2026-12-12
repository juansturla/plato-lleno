// What the payment functions share: settings and a database client. Mercado Pago's URLs can point at a local fake
// (scripts/mp-mock.mjs) for development.
import { createClient } from 'npm:@supabase/supabase-js@2'

export const env = (name: string) => Deno.env.get(name) ?? ''
export const MP_API = () => env('MP_API_URL') || 'https://api.mercadopago.com'
export const MP_AUTH = () => env('MP_AUTH_URL') || 'https://auth.mercadopago.com.ar'
/** The functions' public address: Mercado Pago and browsers come back to it. */
export const FUNCTIONS_URL = () => env('FUNCTIONS_URL').replace(/\/+$/, '')
export const SECRET = () => env('PAYMENTS_SECRET')

/** With the publishable key only: the shared secret is what lets these functions in. */
export const database = () => createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { auth: { persistSession: false } })

/** Mercado Pago refused: 400 or 401 means the shelter's grant or token is no longer valid; other codes may pass. */
export class MpError extends Error {
  constructor(readonly status: number) { super(`Mercado Pago answered ${status}`) }
  get revoked() { return this.status === 400 || this.status === 401 }
}

/** Mercado Pago's OAuth token endpoint, for a first authorization or a refresh. */
export async function mpToken(grant: Record<string, string>) {
  const response = await fetch(`${MP_API()}/oauth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: env('MP_CLIENT_ID'), client_secret: env('MP_CLIENT_SECRET'), ...grant }),
  })
  if (!response.ok) throw new MpError(response.status)
  return await response.json() as { access_token: string; refresh_token: string; user_id: number | string; expires_in: number }
}
