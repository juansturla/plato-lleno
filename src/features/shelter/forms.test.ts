import { describe, expect, it } from 'vitest'
import { emptyPet, petErrors, petValues, saveShelterArgs, shelterDraft, shelterErrors, shelterValues } from './forms'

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
  const draft = {
    name: ' Patitas ', barrio: ' Fisherton', description: '', phone: ' 341 555 ',
    contact_name: ' Marta ', address: '', links: ' @patitas ', cuit: '',
  }
  it('needs a name, and a contact person and phone so an admin can check it', () => {
    expect(shelterErrors(draft)).toEqual({})
    expect(Object.keys(shelterErrors({ ...draft, name: ' ', contact_name: '', phone: ' ' }))).toEqual(['name', 'phone', 'contact_name'])
  })
  it('limits what the database limits', () => {
    expect(shelterErrors({
      name: 'a'.repeat(81), barrio: 'a'.repeat(81), description: 'a'.repeat(1001), phone: '1'.repeat(41),
      contact_name: 'a'.repeat(81), address: 'a'.repeat(201), links: 'a'.repeat(501), cuit: '1'.repeat(21),
    })).toEqual({
      name: expect.any(String), barrio: expect.any(String), description: expect.any(String), phone: expect.any(String),
      contact_name: expect.any(String), address: expect.any(String), links: expect.any(String), cuit: expect.any(String),
    })
  })
  it('sends only the columns the database accepts', () => {
    expect(shelterValues({ ...draft, id: 'x', owner_id: 'y', status: 'approved' } as typeof draft)).toEqual({
      name: 'Patitas', barrio: 'Fisherton', description: '', phone: '341 555',
      contact_name: 'Marta', address: '', links: '@patitas', cuit: '',
    })
  })
})

describe('saveShelterArgs', () => {
  it('names the trimmed values as save_my_shelter expects', () => expect(saveShelterArgs({
    name: ' Patitas ', barrio: '', description: '', phone: '341', contact_name: ' Marta', address: '', links: '', cuit: ' 20-1 ',
  })).toEqual({
    p_name: 'Patitas', p_barrio: '', p_description: '', p_phone: '341',
    p_contact_name: 'Marta', p_address: '', p_links: '', p_cuit: '20-1',
  }))
})

describe('shelterDraft', () => {
  const shelter = { name: 'Patitas', barrio: 'Centro', description: 'Hola', phone: '341' }
  it('joins the shelter and its private details', () => expect(shelterDraft(shelter, { contact_name: 'Marta', address: 'Calle 1', links: '', cuit: '' }))
    .toEqual({ ...shelter, contact_name: 'Marta', address: 'Calle 1', links: '', cuit: '' }))
  it('starts the details empty when there are none yet', () =>
    expect(shelterDraft(shelter, null)).toEqual({ ...shelter, contact_name: '', address: '', links: '', cuit: '' }))
})
