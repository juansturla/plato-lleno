import { describe, expect, it } from 'vitest'
import { DONATION_STATUS, feeSuggestion, mpResultFrom, mpStatus, percent, PURPOSE } from './payments'
import { ars } from './text'

describe('mpResultFrom', () => {
  it('reads how connecting Mercado Pago went', () => {
    expect(mpResultFrom('#/shelter?mp=ok')).toEqual({ ok: true, text: 'Listo: ya podés recibir donaciones por Mercado Pago.' })
    expect(mpResultFrom('#/shelter?mp=in_use')?.ok).toBe(false)
    expect(mpResultFrom('#/shelter?mp=failed')?.text).toBe('No pudimos conectar Mercado Pago. Probá de nuevo.')
    expect(mpResultFrom('#/shelter?mp=cancelled')?.text).toBe('No se conectó Mercado Pago.')
    expect(mpResultFrom('#/shelter?mp=disconnected')).toEqual({ ok: true, text: 'Desconectaste Mercado Pago. Ya no se ofrecen donaciones en tu página.' })
  })
  it('ignores anything else', () => {
    expect(mpResultFrom('#/shelter')).toBeNull()
    expect(mpResultFrom('#/shelter?mp=weird')).toBeNull()
  })
})

describe('feeSuggestion', () => {
  it('says nothing when the fee already matches', () => expect(feeSuggestion(2, 2, 150000)).toBeNull())
  it('suggests the tier rate, with the reason', () => {
    expect(feeSuggestion(0, 2, 150000)).toBe(`Por lo que recibiste en los últimos 30 días (${ars(150000)}), te sugerimos aportar el 2%.`)
    expect(feeSuggestion(3, 0, 20000)).toBe(`Por lo que recibiste en los últimos 30 días (${ars(20000)}), te sugerimos aportar el 0%.`)
  })
})

describe('percent', () => {
  it('writes rates the Argentine way', () => {
    expect(percent(2)).toBe('2%')
    expect(percent(2.5)).toBe('2,5%')
    expect(percent(0)).toBe('0%')
  })
})

describe('labels', () => {
  it('names every donation status and purpose', () => {
    expect(Object.keys(DONATION_STATUS).sort()).toEqual(['approved', 'charged_back', 'failed', 'pending', 'refunded'])
    expect(PURPOSE).toEqual({ food: 'Comida', general: 'Lo que el refugio necesite' })
  })
})

describe('mpStatus', () => {
  const base = { fee_percent: 0, suggested_percent: 0, received_30d: 0, months: [] }
  it('tells a working connection from one that needs reconnecting', () => {
    expect(mpStatus({ ...base, connected: false, broken: false })).toBe('none')
    expect(mpStatus({ ...base, connected: true, broken: false })).toBe('ok')
    expect(mpStatus({ ...base, connected: true, broken: true })).toBe('broken')
  })
})
