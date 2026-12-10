import { describe, expect, it } from 'vitest'
import { emptyPet, petErrors, petValues, shelterErrors, shelterValues } from './forms'

const pet = { ...emptyPet, name: 'Luna', species: 'dog' as const }

describe('petErrors', () => {
  it('needs only a name and a species', () => {
    expect(petErrors(pet)).toEqual({})
    expect(Object.keys(petErrors(emptyPet))).toEqual(['name', 'species'])
  })
  it('does not accept a blank name', () => expect(petErrors({ ...pet, name: '  ' })).toHaveProperty('name'))
  it('limits what the database limits', () => {
    expect(petErrors({ ...pet, name: 'a'.repeat(41) })).toHaveProperty('name')
    expect(petErrors({ ...pet, age: 'a'.repeat(41) })).toHaveProperty('age')
    expect(petErrors({ ...pet, story: 'a'.repeat(2001) })).toHaveProperty('story')
  })
  it('takes 0 to 20 whole portions', () => {
    for (const n of [0, 20]) expect(petErrors({ ...pet, daily_portions: n })).toEqual({})
    for (const n of [-1, 21, 1.5, NaN]) expect(petErrors({ ...pet, daily_portions: n })).toHaveProperty('daily_portions')
  })
})

describe('petValues', () => {
  it('trims the text and keeps only the editable columns', () => {
    const row = { ...pet, name: ' Luna ', age: ' 2 años ', id: 'x', shelter_id: 'y' }
    expect(petValues(row)).toEqual({ ...pet, name: 'Luna', age: '2 años' })
  })
})

describe('shelter form', () => {
  const draft = { name: ' Patitas ', barrio: ' Fisherton', description: '', phone: ' 341 555 ' }
  it('needs only a name', () => {
    expect(shelterErrors(draft)).toEqual({})
    expect(shelterErrors({ ...draft, name: ' ' })).toHaveProperty('name')
  })
  it('limits what the database limits', () => {
    expect(shelterErrors({ name: 'a'.repeat(81), barrio: 'a'.repeat(81), description: 'a'.repeat(1001), phone: '1'.repeat(41) }))
      .toEqual({ name: expect.any(String), barrio: expect.any(String), description: expect.any(String), phone: expect.any(String) })
  })
  it('sends only the columns the database accepts', () => {
    expect(shelterValues({ ...draft, id: 'x', owner_id: 'y' } as typeof draft))
      .toEqual({ name: 'Patitas', barrio: 'Fisherton', description: '', phone: '341 555' })
  })
})
