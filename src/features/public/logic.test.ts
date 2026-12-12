import { describe, expect, it } from 'vitest'
import type { Feeding, PetWithShelter } from '../../lib/types'
import { anyFeeder, reportError, byMeal, canEat, feedingSentence, feedingStep, isServing, money, petFacts, portionsToday, sheltersByMeal, statusLabel, timeAgo, visiblePets, galleryQuery, liveFilter } from './logic'

const pet = (p: Partial<PetWithShelter>): PetWithShelter => ({
  id: 'p', shelter_id: 's', name: 'Luna', species: 'dog', sex: 'female', age: '2 años', size: 'medium', status: 'available',
  story: '', photo_url: null, daily_portions: 5, created_at: '2026-12-01T12:00:00Z', archived_at: null,
  shelters: { id: 's', name: 'Patitas', barrio: 'Pichincha', phone: '', has_feeder: false }, ...p,
})
const feeding = (f: Partial<Feeding>): Feeding => ({
  id: 'f', pet_id: 'p', donor_name: 'Juan', source: 'donation', status: 'done', created_at: '2026-12-10T15:00:00Z', done_at: null, ...f,
})
const all = { species: 'all', size: 'all', onlyAvailable: false } as const
const ids = (pets: PetWithShelter[]) => pets.map((p) => p.id)

describe('visiblePets', () => {
  const pets = [
    pet({ id: 'adopted', status: 'adopted', created_at: '2026-12-09T12:00:00Z' }),
    pet({ id: 'old', species: 'cat', size: 'small' }),
    pet({ id: 'treated', status: 'in_treatment', created_at: '2026-12-08T12:00:00Z' }),
    pet({ id: 'new', created_at: '2026-12-07T12:00:00Z' }),
  ]
  it('puts the newest first and adopted pets last', () =>
    expect(ids(visiblePets(pets, all))).toEqual(['new', 'old', 'treated', 'adopted']))
  it('filters by species and size', () => {
    expect(ids(visiblePets(pets, { ...all, species: 'cat' }))).toEqual(['old'])
    expect(ids(visiblePets(pets, { ...all, species: 'dog', size: 'small' }))).toEqual([])
  })
  it('keeps only pets people can apply for', () =>
    expect(ids(visiblePets([...pets, pet({ id: 'talking', status: 'in_process' })], { ...all, onlyAvailable: true })))
      .toEqual(['new', 'old', 'talking']))
  it('does not reorder the original list', () => {
    visiblePets(pets, all)
    expect(pets[0].id).toBe('adopted')
  })
})

describe('portionsToday', () => {
  const now = new Date('2026-12-10T12:00:00Z')
  it('starts the day at midnight in Argentina (03:00 UTC)', () => {
    expect(portionsToday([feeding({ created_at: '2026-12-10T03:00:00Z' })], 'p', now)).toBe(1)
    expect(portionsToday([feeding({ created_at: '2026-12-10T02:59:59Z' })], 'p', now)).toBe(0)
  })
  it('is still today late at night in Argentina', () =>
    expect(portionsToday([feeding({})], 'p', new Date('2026-12-11T02:30:00Z'))).toBe(1))
  it('counts every status, for that pet only', () =>
    expect(portionsToday([feeding({ status: 'failed' }), feeding({ status: 'pending' }), feeding({ pet_id: 'x' })], 'p', now)).toBe(2))
})

describe('timeAgo', () => {
  const now = new Date('2026-12-10T12:00:00Z')
  it.each([
    ['2026-12-10T12:00:05Z', 'recién'], ['2026-12-10T11:59:10Z', 'recién'], ['2026-12-10T11:55:00Z', 'hace 5 min'],
    ['2026-12-10T09:00:00Z', 'hace 3 h'], ['2026-12-09T11:00:00Z', 'ayer'], ['2026-12-07T11:00:00Z', 'hace 3 días'],
  ])('%s → %s', (iso, text) => expect(timeAgo(iso, now)).toBe(text))
})

describe('feeding labels', () => {
  it('never claims the pet ate before the feeder says so', () => {
    expect(feedingSentence('pending')).toBe('le mandó comida a')
    expect(feedingSentence('dispensing')).toBe('le está sirviendo a')
    expect(feedingSentence('done')).toBe('le dio de comer a')
    expect(feedingSentence('failed')).toBe('quiso darle de comer a')
  })
  it('explains each step of a feeding', () => {
    expect(feedingStep('pending', 'Luna')).toMatchObject({ step: 1, title: 'Avisándole al comedero…' })
    expect(feedingStep('dispensing', 'Luna')).toMatchObject({ step: 2, title: '¡Está cayendo la comida!' })
    expect(feedingStep('done', 'Luna')).toMatchObject({ step: 3, title: '¡Luna tiene el plato lleno!' })
    expect(feedingStep('failed', 'Luna')).toMatchObject({ step: 0, title: 'El comedero no respondió' })
  })
  it('a pet is being served only while a recent feeding is on its way', () => {
    const now = new Date('2026-12-10T15:00:30Z')
    expect(isServing([feeding({ status: 'pending' })], 'p', now)).toBe(true)
    expect(isServing([feeding({ status: 'dispensing' })], 'p', now)).toBe(true)
    expect(isServing([feeding({ status: 'done' })], 'p', now)).toBe(false)
    expect(isServing([feeding({ status: 'pending' })], 'x', now)).toBe(false)
    expect(isServing([feeding({ status: 'pending' })], 'p', new Date('2026-12-10T15:10:00Z'))).toBe(false)
  })
})

describe('pet labels', () => {
  it('agrees with the sex of the pet', () => {
    expect(statusLabel(pet({ status: 'adopted' }))).toBe('Adoptada')
    expect(statusLabel(pet({ status: 'adopted', sex: 'male' }))).toBe('Adoptado')
    expect(statusLabel(pet({ status: 'in_treatment' }))).toBe('En tratamiento')
    expect(statusLabel(pet({}))).toBe('Disponible')
    expect(statusLabel(pet({ status: 'in_process' }))).toBe('En conversación')
  })
  it('lists what is known', () => {
    expect(petFacts(pet({}))).toEqual(['Hembra', '2 años', 'Tamaño mediano'])
    expect(petFacts(pet({ sex: 'unknown', age: ' ', size: 'small' }))).toEqual(['Tamaño chico'])
  })
  it('writes pesos the Argentine way', () => expect(money(2500)).toBe('$2.500'))
})

describe('who can eat now', () => {
  const now = new Date('2026-12-10T16:00:00Z')
  const eaten = (pet_id: string, n: number) => Array.from({ length: n }, () => feeding({ pet_id }))
  it('needs a portion left today and no home yet', () => {
    expect(canEat(pet({}), 4)).toBe(true)
    expect(canEat(pet({}), 5)).toBe(false)
    expect(canEat(pet({ status: 'in_treatment' }), 0)).toBe(true)
    expect(canEat(pet({ status: 'adopted' }), 0)).toBe(false)
    expect(canEat(pet({ daily_portions: 0 }), 0)).toBe(false)
  })
  it('puts whoever ate least first, and the rest apart with adopted pets last', () => {
    const pets = [pet({ id: 'home', status: 'adopted' }), pet({ id: 'full', daily_portions: 2 }), pet({ id: 'two' }), pet({ id: 'none' })]
    const { hungry, rest } = byMeal(pets, [...eaten('full', 2), ...eaten('two', 2)], now)
    expect(ids(hungry)).toEqual(['none', 'two'])
    expect(ids(rest)).toEqual(['full', 'home'])
  })
  it('forgets what they ate yesterday', () =>
    expect(byMeal([pet({ daily_portions: 1 })], [feeding({ created_at: '2026-12-09T15:00:00Z' })], now).hungry).toHaveLength(1))
  it('counts them per shelter, most first, then by name', () => {
    const shelters = [{ id: 'z', name: 'Zeta' }, { id: 'a', name: 'Alfa' }, { id: 's', name: 'Patitas' }]
    const pets = [pet({ id: '1' }), pet({ id: '2' }), pet({ id: '3', daily_portions: 1 }), pet({ id: '4', shelter_id: 'z', status: 'adopted' })]
    expect(sheltersByMeal(shelters, pets, eaten('3', 1), now).map((s) => [s.id, s.hungry])).toEqual([['s', 2], ['a', 0], ['z', 0]])
  })
})

describe('anyFeeder', () => {
  const withFeeder = pet({ shelters: { id: 's2', name: 'Comedero', barrio: '', phone: '', has_feeder: true } })
  it('is false when no shelter has a feeder', () => expect(anyFeeder([pet({}), pet({ id: 'q' })])).toBe(false))
  it('is true when one pet lives in a shelter with a feeder', () => expect(anyFeeder([pet({}), withFeeder])).toBe(true))
  it('ignores adopted pets, which no longer eat there', () =>
    expect(anyFeeder([{ ...withFeeder, status: 'adopted' }])).toBe(false))
  it('is false with no pets', () => expect(anyFeeder([])).toBe(false))
})

describe('reportError', () => {
  it('needs a reason', () => expect(reportError('   ')).toMatch(/Contanos/))
  it('limits it to what the database takes', () => expect(reportError('a'.repeat(501))).toMatch(/500/))
  it('accepts a normal reason', () => expect(reportError(' Esta foto es de mi perro ')).toBeNull())
})

describe('galleryQuery', () => {
  it('asks for every pet with no filters', () =>
    expect(galleryQuery(all)).toEqual({ eq: [], statusIn: null }))
  it('turns the filters into conditions', () =>
    expect(galleryQuery({ species: 'cat', size: 'small', onlyAvailable: true }))
      .toEqual({ eq: [['species', 'cat'], ['size', 'small']], statusIn: ['available', 'in_process'] }))
})

describe('liveFilter', () => {
  it('limits live updates to the rows on screen', () =>
    expect(liveFilter('pet_id', ['a', 'b'])).toBe('pet_id=in.(a,b)'))
  it('listens to the whole table when nothing or too much is on screen', () => {
    expect(liveFilter('id', [])).toBeUndefined()
    expect(liveFilter('id', Array.from({ length: 101 }, (_, i) => `p${i}`))).toBeUndefined()
  })
})
