// Mercado Pago, the pure parts: signatures, input, the checkout and the authorization link.
// Imported by the Edge Functions (Deno) and by the tests (vitest): only Web APIs here.

/**
 * A webhook is genuine when x-signature ("ts=…,v1=…") is the HMAC-SHA256, with our webhook secret, of
 * "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" (Mercado Pago's documented manifest).
 */
export async function verifySignature({ header, requestId, dataId, secret }: {
  header: string | null; requestId: string | null; dataId: string; secret: string
}): Promise<boolean> {
  if (!header || !secret) return false
  const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=', 2) as [string, string]))
  const { ts, v1 } = parts
  if (!ts || !v1) return false
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId
  const manifest = `id:${id};request-id:${requestId ?? ''};ts:${ts};`
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest)))
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')
  if (expected.length !== v1.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ v1.charCodeAt(i)
  return diff === 0
}

export type Purpose = 'food' | 'treatment'
export type DonationInput = { shelter_id: string; pet_id: string | null; amount: number; purpose: Purpose; donor_name: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What the donate form sends, checked. The database checks it again. */
export function donationInput(body: unknown): DonationInput | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const petId = b.pet_id ?? null
  if (typeof b.shelter_id !== 'string' || !UUID.test(b.shelter_id)) return null
  if (petId !== null && (typeof petId !== 'string' || !UUID.test(petId))) return null
  if (typeof b.amount !== 'number' || !Number.isInteger(b.amount) || b.amount < 100 || b.amount > 1000000) return null
  if (b.purpose !== 'food' && b.purpose !== 'treatment') return null
  const donor = typeof b.donor_name === 'string' ? b.donor_name.trim().slice(0, 40) : ''
  return { shelter_id: b.shelter_id, pet_id: petId as string | null, amount: b.amount, purpose: b.purpose, donor_name: donor }
}

/** The checkout, created with the shelter's token: the money goes to the shelter, marketplace_fee to the site. */
export function preferenceBody({ donationId, amount, fee, purpose, shelter, pet, siteUrl, functionsUrl }: {
  donationId: string; amount: number; fee: number; purpose: Purpose; shelter: string; pet: string | null; siteUrl: string; functionsUrl: string
}) {
  const site = siteUrl.replace(/\/+$/, '')
  const what = purpose === 'treatment' ? `los tratamientos${pet ? ` de ${pet}` : ''}` : `la comida${pet ? ` de ${pet}` : ''}`
  const back = `${site}/#/gracias?d=${donationId}`
  return {
    items: [{ id: donationId, title: `Donación a ${shelter} para ${what}`, quantity: 1, unit_price: amount, currency_id: 'ARS' }],
    marketplace_fee: fee,
    external_reference: donationId,
    notification_url: `${functionsUrl.replace(/\/+$/, '')}/mp-webhook`,
    back_urls: { success: back, pending: back, failure: back },
    auto_return: 'approved',
    statement_descriptor: 'PLATO LLENO',
  }
}

/** Where a shelter authorizes the site to create payments on its account (OAuth). */
export function authorizeUrl({ authUrl, clientId, state, redirectUri }: { authUrl: string; clientId: string; state: string; redirectUri: string }) {
  const url = new URL('/authorization', authUrl)
  url.search = new URLSearchParams({ client_id: clientId, response_type: 'code', platform_id: 'mp', state, redirect_uri: redirectUri }).toString()
  return url.toString()
}
