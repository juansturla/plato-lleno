// What the Twitch functions share. Twitch's URLs can point at a local fake (scripts/twitch-mock.mjs) for development.
import { env } from './payments-env.ts'

export const TWITCH_API = () => env('TWITCH_API_URL') || 'https://api.twitch.tv'
/** Where the shelter's browser signs in. */
export const TWITCH_AUTH = () => env('TWITCH_AUTH_URL') || 'https://id.twitch.tv'
/** The same service, as the functions reach it (locally the fake is at another address from inside Docker). */
const TWITCH_ID = () => env('TWITCH_ID_URL') || 'https://id.twitch.tv'
/** Lets the functions into the stream_* database functions (Vault: twitch_secret). */
export const TWITCH_SECRET = () => env('TWITCH_SECRET')

async function form(path: string, fields: Record<string, string>) {
  const response = await fetch(`${TWITCH_ID()}${path}`, { method: 'POST', body: new URLSearchParams(fields) })
  if (!response.ok) throw new Error(`Twitch ${path} answered ${response.status}`)
  return response
}

/** A shelter's sign-in code, swapped for a short-lived user token. */
export async function userToken(code: string, redirectUri: string): Promise<string> {
  const response = await form('/oauth2/token', {
    client_id: env('TWITCH_CLIENT_ID'), client_secret: env('TWITCH_CLIENT_SECRET'), code, grant_type: 'authorization_code', redirect_uri: redirectUri,
  })
  return (await response.json() as { access_token: string }).access_token
}

/** The site's own token, for public data and EventSub. */
export async function appToken(): Promise<string> {
  const response = await form('/oauth2/token', {
    client_id: env('TWITCH_CLIENT_ID'), client_secret: env('TWITCH_CLIENT_SECRET'), grant_type: 'client_credentials',
  })
  return (await response.json() as { access_token: string }).access_token
}

export async function revoke(token: string) {
  await form('/oauth2/revoke', { client_id: env('TWITCH_CLIENT_ID'), token }).catch(() => undefined)
}

export function helix(path: string, token: string, init: RequestInit = {}) {
  return fetch(`${TWITCH_API()}/helix${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'client-id': env('TWITCH_CLIENT_ID'), 'content-type': 'application/json', ...init.headers },
  })
}
