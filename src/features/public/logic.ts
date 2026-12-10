import type { Feeding, FeedingStatus, Pet, PetStatus, PetWithShelter, Species } from '../../lib/types'

export type Filters = { species: Species | 'all'; size: Pet['size'] | 'all'; onlyAvailable: boolean }

const ORDER: Record<PetStatus, number> = { available: 0, in_treatment: 1, adopted: 2 }

export function visiblePets(pets: PetWithShelter[], f: Filters): PetWithShelter[] {
  return pets
    .filter((p) => (f.species === 'all' || p.species === f.species)
      && (f.size === 'all' || p.size === f.size)
      && (!f.onlyAvailable || p.status === 'available'))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.created_at.localeCompare(a.created_at))
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })

/** Every status counts, like the daily cap in the database's `donate`. */
export function portionsToday(feedings: Feeding[], petId: string, now: Date): number {
  const today = dayFormat.format(now)
  return feedings.filter((f) => f.pet_id === petId && dayFormat.format(new Date(f.created_at)) === today).length
}

export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'recién'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'ayer' : `hace ${days} días`
}

/** Goes between the donor's name and the pet's name. */
export const feedingSentence = (status: FeedingStatus) => ({
  pending: 'le mandó comida a',
  dispensing: 'le está sirviendo a',
  done: 'le dio de comer a',
  failed: 'quiso darle de comer a',
})[status]

export const feedingStep = (status: FeedingStatus, pet: string) => ({
  pending: { step: 1, title: 'Avisándole al comedero…', detail: `Apenas responda, cae la porción de ${pet}.` },
  dispensing: { step: 2, title: '¡Está cayendo la comida!', detail: `${pet} ya escucha el ruidito.` },
  done: { step: 3, title: `¡${pet} tiene el plato lleno!`, detail: 'Gracias. Lo hiciste vos.' },
  failed: { step: 0, title: 'El comedero no respondió', detail: 'No pudimos confirmar que cayó la comida. No lo repetimos, para no servirle dos veces.' },
})[status]

/** Food is on its way right now. An old unfinished feeding means the feeder is off. */
export function isServing(feedings: Feeding[], petId: string, now: Date): boolean {
  return feedings.some((f) => f.pet_id === petId && (f.status === 'pending' || f.status === 'dispensing')
    && now.getTime() - new Date(f.created_at).getTime() < 120_000)
}

export function statusLabel({ status, sex }: Pick<Pet, 'status' | 'sex'>): string {
  if (status === 'adopted') return sex === 'female' ? 'Adoptada' : 'Adoptado'
  return status === 'in_treatment' ? 'En tratamiento' : 'Disponible'
}

export function petFacts(pet: Pet): string[] {
  return [
    { female: 'Hembra', male: 'Macho', unknown: '' }[pet.sex],
    pet.age.trim(),
    { small: 'Tamaño chico', medium: 'Tamaño mediano', large: 'Tamaño grande' }[pet.size],
  ].filter(Boolean)
}

export const money = (pesos: number) => `$${pesos.toLocaleString('es-AR')}`
