import { describe, expect, it } from 'vitest'
import { applyError, sortApplications, statusInfo, telHref, unavailableText, validateApplication } from './adoption'

const ok = { applicant_name: ' Ana ', phone: ' 341 555-1234 ', housing: 'Casa con patio', message: ' Hola ' }

describe('validateApplication', () => {
  it('trims and accepts good values', () => {
    expect(validateApplication(ok)).toEqual({
      values: { applicant_name: 'Ana', phone: '341 555-1234', housing: 'Casa con patio', message: 'Hola' }, errors: {},
    })
  })
  it('allows an empty message', () => expect(validateApplication({ ...ok, message: '' }).errors).toEqual({}))
  it.each([
    ['applicant_name', '  '], ['applicant_name', 'a'.repeat(81)],
    ['phone', ''], ['phone', 'llamame'], ['phone', '12345'], ['phone', '1'.repeat(41)],
    ['housing', ''], ['housing', 'a'.repeat(201)], ['message', 'a'.repeat(1001)],
  ])('rejects a bad %s', (field, value) => {
    expect(Object.keys(validateApplication({ ...ok, [field]: value }).errors)).toEqual([field])
  })
})

describe('applyError', () => {
  it('treats a duplicate as already applied', () => expect(applyError({ code: '23505' })).toEqual({ alreadyApplied: true }))
  it('explains a pet that stopped being available', () =>
    expect(applyError({ code: '42501' })).toMatchObject({ message: expect.stringMatching(/disponible/) }))
  it('explains the daily limit', () =>
    expect(applyError({ code: 'P0001', message: 'too_many' })).toMatchObject({ message: expect.stringMatching(/mañana/) }))
  it('has a fallback', () => expect(applyError({ code: 'x' })).toMatchObject({ message: expect.stringMatching(/de nuevo/) }))
})

describe('statusInfo', () => {
  it('names each status', () => {
    expect(statusInfo('pending', 'Luna').label).toBe('Pendiente')
    expect(statusInfo('accepted', 'Luna').label).toBe('Aceptada')
    expect(statusInfo('rejected', 'Luna').label).toBe('No aceptada')
    expect(statusInfo('withdrawn', 'Luna').label).toBe('Cancelada')
  })
  it('says the shelter reviews a pending application and will call', () =>
    expect(statusInfo('pending', 'Luna').text).toMatch(/refugio.*llam/))
  it('says the shelter chose them once accepted', () =>
    expect(statusInfo('accepted', 'Luna')).toMatchObject({ label: 'Aceptada', text: expect.stringMatching(/refugio/) }))
  it('names the pet when celebrating', () => expect(statusInfo('accepted', 'Luna').title).toContain('Luna'))
})

describe('unavailableText', () => {
  it('is empty for an available pet', () => expect(unavailableText('available', 'Luna')).toBeNull())
  it('is empty while the shelter talks to someone: people can still apply', () =>
    expect(unavailableText('in_process', 'Luna')).toBeNull())
  it('says why otherwise', () => {
    expect(unavailableText('adopted', 'Luna')).toMatch(/Luna.*familia/)
    expect(unavailableText('in_treatment', 'Luna')).toMatch(/Luna.*tratamiento/)
  })
})

it('telHref keeps digits and a leading plus', () => {
  expect(telHref('+54 (341) 555-1234')).toBe('tel:+543415551234')
  expect(telHref('0341 555 1234')).toBe('tel:03415551234')
})

it('sortApplications puts accepted first, then newest', () => {
  const rows = [
    { id: 'a', status: 'rejected' as const, created_at: '2026-12-10T10:00:00Z' },
    { id: 'b', status: 'accepted' as const, created_at: '2026-12-01T10:00:00Z' },
    { id: 'c', status: 'pending' as const, created_at: '2026-12-10T11:00:00Z' },
  ]
  expect(sortApplications(rows).map((r) => r.id)).toEqual(['b', 'c', 'a'])
})
