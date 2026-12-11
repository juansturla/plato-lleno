import type { Pet, Shelter, ShelterDetails, Species } from '../../lib/types'

// Limits match the checks in supabase/migrations.
export type ShelterDraft = Pick<Shelter, 'name' | 'barrio' | 'description' | 'phone'> & Omit<ShelterDetails, 'shelter_id'>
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
  if (!d.phone.trim()) e.phone = 'Dejanos un teléfono: lo usamos para revisar el refugio.'
  else if (d.phone.trim().length > 40) e.phone = tooLong(40)
  if (!d.contact_name.trim()) e.contact_name = 'Decinos quién está a cargo.'
  else if (d.contact_name.trim().length > 80) e.contact_name = tooLong(80)
  if (d.address.trim().length > 200) e.address = tooLong(200)
  if (d.links.trim().length > 500) e.links = tooLong(500)
  if (d.cuit.trim().length > 20) e.cuit = tooLong(20)
  return e
}

/** Only these fields, trimmed: save_my_shelter takes exactly these. */
export const shelterValues = (d: ShelterDraft): ShelterDraft => ({
  name: d.name.trim(), barrio: d.barrio.trim(), description: d.description.trim(), phone: d.phone.trim(),
  contact_name: d.contact_name.trim(), address: d.address.trim(), links: d.links.trim(), cuit: d.cuit.trim(),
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

/** The arguments of the database's save_my_shelter. */
export function saveShelterArgs(d: ShelterDraft) {
  const v = shelterValues(d)
  return {
    p_name: v.name, p_barrio: v.barrio, p_description: v.description, p_phone: v.phone,
    p_contact_name: v.contact_name, p_address: v.address, p_links: v.links, p_cuit: v.cuit,
  }
}

export const emptyShelter = (name = ''): ShelterDraft =>
  ({ name, barrio: '', description: '', phone: '', contact_name: '', address: '', links: '', cuit: '' })

/** The form's starting values: the shelter, plus its private details if it has them. */
export const shelterDraft = (
  s: Pick<Shelter, 'name' | 'barrio' | 'description' | 'phone'>, d: Omit<ShelterDetails, 'shelter_id'> | null,
): ShelterDraft => ({
  name: s.name, barrio: s.barrio, description: s.description, phone: s.phone,
  contact_name: d?.contact_name ?? '', address: d?.address ?? '', links: d?.links ?? '', cuit: d?.cuit ?? '',
})
