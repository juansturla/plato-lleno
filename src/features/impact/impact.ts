import type { Pet } from '../../lib/types'

export type ImpactRow = {
  shelter_id: string; name: string; barrio: string
  donated: number; donations: number; meals: number; pending_requests: number
}
export type ImpactPet = Pick<Pet, 'id' | 'shelter_id' | 'name' | 'status' | 'photo_url'>

const sum = (rows: ImpactRow[], key: 'donated' | 'donations' | 'meals' | 'pending_requests') =>
  rows.reduce((n, r) => n + r[key], 0)
const countAdopted = (pets: ImpactPet[]) => pets.filter((p) => p.status === 'adopted').length

export function totals(rows: ImpactRow[], pets: ImpactPet[]) {
  const adopted = countAdopted(pets)
  return {
    shelters: rows.length, pets: pets.length, adopted, waiting: pets.length - adopted,
    donated: sum(rows, 'donated'), donations: sum(rows, 'donations'), meals: sum(rows, 'meals'), pending: sum(rows, 'pending_requests'),
  }
}

export const rankShelters = (rows: ImpactRow[], pets: ImpactPet[]) =>
  rows
    .map((r) => {
      const own = pets.filter((p) => p.shelter_id === r.shelter_id)
      return { ...r, pets: own, adopted: countAdopted(own) }
    })
    .sort((a, b) => b.donated - a.donated || a.name.localeCompare(b.name, 'es'))
