import type { Feeding, FeedingStatus, Pet, PetStatus, PetWithShelter, Species } from '../../lib/types'

export type Filters = { species: Species | 'all'; size: Pet['size'] | 'all'; onlyAvailable: boolean }

const ORDER: Record<PetStatus, number> = { available: 0, in_process: 1, in_treatment: 2, adopted: 3 }

const byStatus = (a: Pet, b: Pet) => ORDER[a.status] - ORDER[b.status] || b.created_at.localeCompare(a.created_at)

export function visiblePets(pets: PetWithShelter[], f: Filters): PetWithShelter[] {
  return pets
    .filter((p) => (f.species === 'all' || p.species === f.species)
      && (f.size === 'all' || p.size === f.size)
      && (!f.onlyAvailable || p.status === 'available' || p.status === 'in_process'))
    .sort(byStatus)
}

/** Pets per gallery page. */
export const PAGE_SIZE = 24

/** The gallery's filters as database conditions. */
export function galleryQuery(f: Filters): { eq: [string, string][]; statusIn: PetStatus[] | null } {
  const eq: [string, string][] = []
  if (f.species !== 'all') eq.push(['species', f.species])
  if (f.size !== 'all') eq.push(['size', f.size])
  return { eq, statusIn: f.onlyAvailable ? ['available', 'in_process'] : null }
}

/** A Realtime filter for the rows on screen; Realtime takes at most 100 values, so past that it listens to everything. */
export function liveFilter(column: string, ids: string[]): string | undefined {
  return ids.length > 0 && ids.length <= 100 ? `${column}=in.(${ids.join(',')})` : undefined
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })

/** Every status counts, like the daily cap in the database's `donate`. */
export function portionsToday(feedings: Feeding[], petId: string, now: Date): number {
  const today = dayFormat.format(now)
  return feedings.filter((f) => f.pet_id === petId && dayFormat.format(new Date(f.created_at)) === today).length
}

/** Same rule as `donate` in the database: past this, the money goes to the shelter's fund. */
export const canEat = (pet: Pet, used: number) => pet.status !== 'adopted' && used < pet.daily_portions

/** `hungry` can eat right now, whoever ate least first. `rest` already ate or has a home. */
export function byMeal<P extends Pet>(pets: P[], feedings: Feeding[], now: Date): { hungry: P[]; rest: P[] } {
  const used = new Map(pets.map((p) => [p.id, portionsToday(feedings, p.id, now)]))
  const inOrder = [...pets].sort(byStatus)
  return {
    hungry: inOrder.filter((p) => canEat(p, used.get(p.id)!)).sort((a, b) => used.get(a.id)! - used.get(b.id)!),
    rest: inOrder.filter((p) => !canEat(p, used.get(p.id)!)),
  }
}

/** Each shelter with how many of its pets can eat now, most first. */
export function sheltersByMeal<S extends { id: string; name: string }>(shelters: S[], pets: Pet[], feedings: Feeding[], now: Date): (S & { hungry: number })[] {
  const hungry = pets.filter((p) => canEat(p, portionsToday(feedings, p.id, now)))
  return shelters
    .map((s) => ({ ...s, hungry: hungry.filter((p) => p.shelter_id === s.id).length }))
    .sort((a, b) => b.hungry - a.hungry || a.name.localeCompare(b.name, 'es'))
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
  if (status === 'in_process') return 'En conversación'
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

/** The bowl and the live meal feed only make sense where a feeder is serving someone. */
export const anyFeeder = (pets: PetWithShelter[]) => pets.some((p) => p.status !== 'adopted' && p.shelters.has_feeder)

/** Same limit as reports.reason in the database. */
export function reportError(reason: string): string | null {
  const text = reason.trim()
  if (!text) return 'Contanos qué pasa.'
  if (text.length > 500) return 'Usá hasta 500 letras.'
  return null
}
