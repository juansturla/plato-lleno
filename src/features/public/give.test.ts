import { describe, expect, it } from 'vitest'
import { donationAmount, giveError } from './give'

describe('donationAmount', () => {
  it('takes a preset', () => expect(donationAmount(2500, '')).toEqual({ amount: 2500 }))
  it('reads another amount, with or without dots', () => {
    expect(donationAmount('other', '7.500')).toEqual({ amount: 7500 })
    expect(donationAmount('other', ' 12000 ')).toEqual({ amount: 12000 })
  })
  it('asks for a sensible amount', () => {
    expect(donationAmount('other', '')).toEqual({ error: 'Escribí cuánto querés donar.' })
    expect(donationAmount('other', 'mil')).toEqual({ error: 'Escribí cuánto querés donar.' })
    expect(donationAmount('other', '50')).toEqual({ error: 'El mínimo es $ 100.' })
    expect(donationAmount('other', '2000000')).toEqual({ error: 'El máximo es $ 1.000.000.' })
    expect(donationAmount('other', '100,50')).toEqual({ error: 'Escribí cuánto querés donar.' })
  })
})

describe('giveError', () => {
  it('explains a shelter that stopped taking donations', () => expect(giveError('not_accepting')).toMatch(/no está recibiendo/))
  it('has a fallback', () => expect(giveError('boom')).toBe('No pudimos abrir Mercado Pago. Probá de nuevo.'))
})
