import type { Route } from '../../lib/route'
import type { Pet } from '../../lib/types'

type KnownPet = Pick<Pet, 'id' | 'status' | 'shelter_id'>

/** Remembers every pet's status, to tell a new adoption from old news: Realtime does not say what a row was before. */
export function adoptionWatcher() {
  let known = new Map<string, KnownPet>()
  const celebrated = new Set<string>()
  let touched = new Set<string>() // changed since the last load started; newer than what it brings
  let lastLoad = 0

  return {
    /** Call before loading all pets; pass what was loaded to the function it returns. */
    startLoad() {
      const load = ++lastLoad
      touched = new Set()
      return (pets: KnownPet[]) => {
        if (load !== lastLoad) return
        const next = new Map(pets.map((p) => [p.id, p]))
        for (const id of touched) {
          const pet = known.get(id)
          if (pet) next.set(id, pet)
          else next.delete(id)
        }
        known = next
      }
    },
    /** A row was added or updated. True when it is a new adoption. */
    changed(pet: KnownPet): boolean {
      const before = known.get(pet.id)?.status
      known.set(pet.id, pet)
      touched.add(pet.id)
      if (!before || before === 'adopted' || pet.status !== 'adopted' || celebrated.has(pet.id)) return false
      celebrated.add(pet.id)
      return true
    },
    removed(id: string) {
      known.delete(id)
      touched.add(id)
    },
    shelterOf: (petId: string) => known.get(petId)?.shelter_id,
  }
}

type Viewer = { userShelterProfile: string | undefined; shelterOf: (petId: string) => string | undefined }

/** Who sees an adoption: `ownerId` is the profile that owns the pet's shelter. */
export function showsAdoption(route: Route, adoption: { shelterId: string; ownerId?: string }, viewer: Viewer): boolean {
  switch (route.page) {
    case 'gallery':
    case 'impacto': return true
    case 'refugio': return route.id === adoption.shelterId
    case 'pet': return viewer.shelterOf(route.id) === adoption.shelterId
    case 'shelter': return !!viewer.userShelterProfile && viewer.userShelterProfile === adoption.ownerId
    default: return false
  }
}
