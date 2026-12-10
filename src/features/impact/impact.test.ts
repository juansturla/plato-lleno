import { describe, expect, it } from 'vitest'
import { rankShelters, totals, type ImpactPet, type ImpactRow } from './impact'

const row = (id: string, o: Partial<ImpactRow> = {}): ImpactRow =>
  ({ shelter_id: id, name: id, barrio: '', donated: 0, donations: 0, meals: 0, pending_requests: 0, ...o })
const pet = (id: string, shelter_id: string, status: ImpactPet['status'] = 'available'): ImpactPet =>
  ({ id, shelter_id, name: id, status, photo_url: null })

describe('totals', () => {
  it('is all zeros with no shelters', () =>
    expect(totals([], [])).toEqual({ shelters: 0, pets: 0, adopted: 0, waiting: 0, donated: 0, donations: 0, meals: 0, pending: 0 }))
  it('adds up every shelter and counts pets by status', () => {
    const rows = [row('a', { donated: 500, donations: 2, meals: 1, pending_requests: 3 }), row('b', { donated: 1000, donations: 1, meals: 4 })]
    const pets = [pet('1', 'a'), pet('2', 'a', 'adopted'), pet('3', 'b', 'in_treatment')]
    expect(totals(rows, pets)).toEqual({ shelters: 2, pets: 3, adopted: 1, waiting: 2, donated: 1500, donations: 3, meals: 5, pending: 3 })
  })
})

describe('rankShelters', () => {
  it('puts the most donated first, then by name, each with its pets', () => {
    const ranked = rankShelters([row('b'), row('c', { donated: 900 }), row('a')], [pet('1', 'a'), pet('2', 'a', 'adopted')])
    expect(ranked.map((s) => s.shelter_id)).toEqual(['c', 'a', 'b'])
    expect(ranked[1].pets.map((p) => p.id)).toEqual(['1', '2'])
    expect(ranked[1].adopted).toBe(1)
    expect(ranked[2].pets).toEqual([])
  })
})
