import { describe, expect, it } from 'vitest'
import { adoptionWatcher, showsAdoption } from './adoptions'

const pet = (id: string, status: 'available' | 'in_treatment' | 'adopted') => ({ id, status, shelter_id: 's1' })

describe('adoptionWatcher', () => {
  it('celebrates a known pet that becomes adopted', () => {
    const w = adoptionWatcher()
    w.startLoad()([pet('luna', 'available'), pet('tom', 'in_treatment')])
    expect(w.changed(pet('luna', 'adopted'))).toBe(true)
    expect(w.changed(pet('tom', 'adopted'))).toBe(true)
  })

  it('ignores pets already adopted on load, pets it does not know, and other changes', () => {
    const w = adoptionWatcher()
    w.startLoad()([pet('old', 'adopted'), pet('luna', 'available')])
    expect(w.changed(pet('old', 'adopted'))).toBe(false)
    expect(w.changed(pet('stranger', 'adopted'))).toBe(false)
    expect(w.changed(pet('luna', 'in_treatment'))).toBe(false)
  })

  it('celebrates a pet added after the load', () => {
    const w = adoptionWatcher()
    w.startLoad()([])
    expect(w.changed(pet('new', 'available'))).toBe(false)
    expect(w.changed(pet('new', 'adopted'))).toBe(true)
  })

  it('never celebrates the same pet twice', () => {
    const w = adoptionWatcher()
    w.startLoad()([pet('luna', 'available')])
    expect(w.changed(pet('luna', 'adopted'))).toBe(true)
    expect(w.changed(pet('luna', 'adopted'))).toBe(false)
    w.changed(pet('luna', 'available'))
    expect(w.changed(pet('luna', 'adopted'))).toBe(false)
  })

  it('takes adoptions missed while offline as old news', () => {
    const w = adoptionWatcher()
    w.startLoad()([pet('luna', 'available')])
    w.startLoad()([pet('luna', 'adopted')])
    expect(w.changed(pet('luna', 'adopted'))).toBe(false)
  })

  it('trusts a change over a load that started before it', () => {
    const w = adoptionWatcher()
    const loaded = w.startLoad()
    w.changed(pet('luna', 'adopted'))
    loaded([pet('luna', 'available')])
    expect(w.changed(pet('luna', 'adopted'))).toBe(false)
  })

  it('ignores a load that a newer one replaced', () => {
    const w = adoptionWatcher()
    const slow = w.startLoad()
    w.startLoad()([pet('luna', 'adopted')])
    slow([pet('luna', 'available')])
    expect(w.changed(pet('luna', 'adopted'))).toBe(false)
  })

  it('forgets a deleted pet and knows the shelter of the others', () => {
    const w = adoptionWatcher()
    w.startLoad()([pet('luna', 'available')])
    expect(w.shelterOf('luna')).toBe('s1')
    w.removed('luna')
    expect(w.shelterOf('luna')).toBeUndefined()
    expect(w.changed(pet('luna', 'adopted'))).toBe(false)
  })
})

describe('showsAdoption', () => {
  const adoption = { shelterId: 's1', ownerId: 'ana' }
  const viewer = { userShelterProfile: undefined as string | undefined, shelterOf: (id: string) => ({ luna: 's1', tom: 's2' })[id] }
  const shows = (route: Parameters<typeof showsAdoption>[0], v = viewer, a: { shelterId: string; ownerId?: string } = adoption) => showsAdoption(route, a, v)

  it('shows every adoption on the gallery and the projector page', () => {
    expect(shows({ page: 'gallery' })).toBe(true)
    expect(shows({ page: 'impacto' })).toBe(true)
  })

  it('shows only the shelter being looked at', () => {
    expect(shows({ page: 'refugio', id: 's1' })).toBe(true)
    expect(shows({ page: 'refugio', id: 's2' })).toBe(false)
    expect(shows({ page: 'pet', id: 'luna' })).toBe(true)
    expect(shows({ page: 'pet', id: 'tom' })).toBe(false)
    expect(shows({ page: 'pet', id: 'unknown' })).toBe(false)
  })

  it('shows the dashboard only its own adoptions', () => {
    expect(shows({ page: 'shelter' }, { ...viewer, userShelterProfile: 'ana' })).toBe(true)
    expect(shows({ page: 'shelter' }, { ...viewer, userShelterProfile: 'beto' })).toBe(false)
    expect(shows({ page: 'shelter' })).toBe(false)
    expect(shows({ page: 'shelter' }, viewer, { shelterId: 's1' })).toBe(false)
  })

  it('never interrupts sign-in or my applications', () => {
    expect(shows({ page: 'login', role: 'adopter' })).toBe(false)
    expect(shows({ page: 'me' })).toBe(false)
  })
})
