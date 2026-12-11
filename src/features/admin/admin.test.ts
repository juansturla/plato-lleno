import { describe, expect, it } from 'vitest'
import { actionLabel, decisionsFor, mfaStep, noteError, SHELTER_STATUS } from './admin'

describe('decisionsFor', () => {
  const names = (status: Parameters<typeof decisionsFor>[0]) => decisionsFor(status).map((d) => d.decision)
  it('approves or rejects a pending shelter', () => expect(names('pending')).toEqual(['approve', 'reject']))
  it('can still approve a rejected shelter', () => expect(names('rejected')).toEqual(['approve']))
  it('suspends an approved shelter', () => expect(names('approved')).toEqual(['suspend']))
  it('restores a suspended shelter', () => expect(names('suspended')).toEqual(['restore']))
  it('asks for a reason only to reject or suspend', () => {
    expect(decisionsFor('pending').find((d) => d.decision === 'reject')?.needsNote).toBe(true)
    expect(decisionsFor('pending').find((d) => d.decision === 'approve')?.needsNote).toBe(false)
    expect(decisionsFor('approved')[0].needsNote).toBe(true)
  })
})

describe('noteError', () => {
  it('needs a reason when asked', () => expect(noteError('  ', true)).toMatch(/motivo/))
  it('is fine without one when not needed', () => expect(noteError('', false)).toBeNull())
  it('limits it to 500 letters', () => expect(noteError('a'.repeat(501), false)).toMatch(/500/))
})

describe('mfaStep', () => {
  it('asks to set up an app when there is no verified one', () =>
    expect(mfaStep([{ factor_type: 'totp', status: 'unverified' }])).toBe('enroll'))
  it('asks for the code when there is one', () =>
    expect(mfaStep([{ factor_type: 'totp', status: 'verified' }])).toBe('verify'))
  it('ignores other kinds of factors', () => expect(mfaStep([{ factor_type: 'phone', status: 'verified' }])).toBe('enroll'))
})

it('names every shelter status', () =>
  expect(Object.keys(SHELTER_STATUS).sort()).toEqual(['approved', 'pending', 'rejected', 'suspended']))

it('names audit actions, and shows unknown ones as they are', () => {
  expect(actionLabel('approve_shelter')).toBe('Aprobó un refugio')
  expect(actionLabel('something_new')).toBe('something_new')
})
