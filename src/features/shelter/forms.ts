import type { Pet, Shelter, Species } from '../../lib/types'

// Limits match the checks in supabase/migrations.
export type ShelterDraft = Pick<Shelter, 'name' | 'barrio' | 'description' | 'phone'>
export type PetDraft = Pick<Pet, 'name' | 'sex' | 'age' | 'size' | 'status' | 'story' | 'daily_portions'> & { species: Species | '' }
export type Errors<T> = Partial<Record<keyof T, string>>

export const emptyPet: PetDraft = {
  name: '', species: '', sex: 'unknown', age: '', size: 'medium', status: 'available', story: '', daily_portions: 5,
}

const tooLong = (max: number) => `Es muy largo: hasta ${max} letras.`

export function shelterErrors(d: ShelterDraft) {
  const e: Errors<ShelterDraft> = {}
  if (!d.name.trim()) e.name = 'Contanos cómo se llama el refugio.'
  else if (d.name.trim().length > 80) e.name = tooLong(80)
  if (d.barrio.trim().length > 80) e.barrio = tooLong(80)
  if (d.description.trim().length > 1000) e.description = tooLong(1000)
  if (d.phone.trim().length > 40) e.phone = tooLong(40)
  return e
}

/** Only these columns: the database rejects any other. */
export const shelterValues = (d: ShelterDraft): ShelterDraft => ({
  name: d.name.trim(), barrio: d.barrio.trim(), description: d.description.trim(), phone: d.phone.trim(),
})

export function petErrors(d: PetDraft) {
  const e: Errors<PetDraft> = {}
  if (!d.name.trim()) e.name = 'Decinos cómo se llama.'
  else if (d.name.trim().length > 40) e.name = tooLong(40)
  if (!d.species) e.species = 'Elegí qué animal es.'
  if (d.age.trim().length > 40) e.age = tooLong(40)
  if (d.story.trim().length > 2000) e.story = tooLong(2000)
  const n = d.daily_portions
  if (!Number.isInteger(n) || n < 0 || n > 20) e.daily_portions = 'Poné un número de 0 a 20.'
  return e
}

export const petValues = (d: PetDraft): PetDraft => ({
  name: d.name.trim(), species: d.species, sex: d.sex, age: d.age.trim(), size: d.size,
  status: d.status, story: d.story.trim(), daily_portions: d.daily_portions,
})
