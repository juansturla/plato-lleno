import { expect, it } from 'vitest'
import { byRole } from './profiles'

const shelter = { id: 'u', role: 'shelter' as const, name: 'Refugio' }
const adopter = { id: 'u', role: 'adopter' as const, name: 'Ana' }

it('keeps the two profiles of one login apart', () => {
  expect(byRole([adopter, shelter])).toEqual({ shelter, adopter })
  expect(byRole([shelter])).toEqual({ shelter, adopter: null })
  expect(byRole([])).toEqual({ shelter: null, adopter: null })
})
