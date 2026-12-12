import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { authorizeUrl, donationInput, preferenceBody, verifySignature } from './mercadopago.ts'

const secret = 'webhook-secret'
const sign = (manifest: string) => createHmac('sha256', secret).update(manifest).digest('hex')

describe('verifySignature', () => {
  const ok = { dataId: '123456', requestId: 'req-1', secret }
  it('accepts what Mercado Pago signed', async () => {
    const header = `ts=1700000000,v1=${sign('id:123456;request-id:req-1;ts:1700000000;')}`
    expect(await verifySignature({ ...ok, header })).toBe(true)
  })
  it('lowercases an alphanumeric id, as Mercado Pago does', async () => {
    const header = `ts=1,v1=${sign('id:abc9;request-id:req-1;ts:1;')}`
    expect(await verifySignature({ ...ok, dataId: 'ABC9', header })).toBe(true)
  })
  it('refuses anything else', async () => {
    const good = sign('id:123456;request-id:req-1;ts:1700000000;')
    expect(await verifySignature({ ...ok, header: `ts=1700000000,v1=${good}`, dataId: '999' })).toBe(false)
    expect(await verifySignature({ ...ok, header: `ts=1700000001,v1=${good}` })).toBe(false)
    expect(await verifySignature({ ...ok, header: `ts=1700000000,v1=${good}`, secret: 'other' })).toBe(false)
    expect(await verifySignature({ ...ok, header: null })).toBe(false)
    expect(await verifySignature({ ...ok, header: 'garbage' })).toBe(false)
    expect(await verifySignature({ ...ok, header: `ts=1700000000,v1=${good}`, secret: '' })).toBe(false)
  })
})

describe('donationInput', () => {
  const id = '6f1c2b8e-1d2a-4c3b-9e8f-0a1b2c3d4e5f'
  it('accepts a donation to a shelter, for its food or whatever it needs', () => {
    expect(donationInput({ shelter_id: id, amount: 2500, purpose: 'food', donor_name: ' Ana ' }))
      .toEqual({ shelter_id: id, amount: 2500, purpose: 'food', donor_name: 'Ana' })
    expect(donationInput({ shelter_id: id, amount: 100, purpose: 'general' })?.purpose).toBe('general')
  })
  it('ignores a pet: donations go to the shelter', () => {
    expect(donationInput({ shelter_id: id, pet_id: id, amount: 100, purpose: 'food' })).toEqual({ shelter_id: id, amount: 100, purpose: 'food', donor_name: '' })
  })
  it('refuses bad input', () => {
    expect(donationInput(null)).toBeNull()
    expect(donationInput({ shelter_id: 'x', amount: 2500, purpose: 'food' })).toBeNull()
    expect(donationInput({ shelter_id: id, amount: 99, purpose: 'food' })).toBeNull()
    expect(donationInput({ shelter_id: id, amount: 2500.5, purpose: 'food' })).toBeNull()
    expect(donationInput({ shelter_id: id, amount: 1000001, purpose: 'food' })).toBeNull()
    expect(donationInput({ shelter_id: id, amount: 2500, purpose: 'toys' })).toBeNull()
    expect(donationInput({ shelter_id: id, amount: 2500, purpose: 'treatment' })).toBeNull()
  })
})

describe('preferenceBody', () => {
  const body = preferenceBody({
    donationId: 'd1', amount: 2500, fee: 50, purpose: 'food', shelter: 'Patitas',
    siteUrl: 'https://platolleno.ar/', functionsUrl: 'https://x.supabase.co/functions/v1',
  })
  it('charges the donation on the shelter account, with the fee for the site', () => {
    expect(body.items).toEqual([{ id: 'd1', title: 'Donación a Patitas para la comida', quantity: 1, unit_price: 2500, currency_id: 'ARS' }])
    expect(body.marketplace_fee).toBe(50)
    expect(body.external_reference).toBe('d1')
    expect(body.notification_url).toBe('https://x.supabase.co/functions/v1/mp-webhook')
  })
  it('comes back to the site', () => {
    expect(body.back_urls.success).toBe('https://platolleno.ar/#/gracias?d=d1')
    expect(body.auto_return).toBe('approved')
  })
  it('names a general donation by the shelter alone', () => {
    expect(preferenceBody({ donationId: 'd', amount: 100, fee: 0, purpose: 'general', shelter: 'Patitas', siteUrl: 's', functionsUrl: 'f' })
      .items[0].title).toBe('Donación a Patitas')
  })
})

describe('authorizeUrl', () => {
  it('sends the shelter to authorize the site', () => {
    const url = new URL(authorizeUrl({ authUrl: 'https://auth.mercadopago.com.ar', clientId: '123', state: 's t', redirectUri: 'https://x/fn/mp-connect' }))
    expect(url.origin + url.pathname).toBe('https://auth.mercadopago.com.ar/authorization')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: '123', response_type: 'code', platform_id: 'mp', state: 's t', redirect_uri: 'https://x/fn/mp-connect',
    })
  })
})
