import { describe, expect, it } from 'vitest'
import type { Feeding, PetWithShelter } from '../../lib/types'
import { feedingSentence, feedingStep, isServing, money, petFacts, portionsToday, statusLabel, timeAgo, visiblePets } from './logic'

const pet = (p: Partial<PetWithShelter>): PetWithShelter => ({
  id: 'p', shelter_id: 's', name: 'Luna', species: 'dog', sex: 'female', age: '2 años', size: 'medium', status: 'available',
  story: '', photo_url: null, daily_portions: 5, created_at: '2026-12-01T12:00:00Z',
  shelters: { id: 's', name: 'Patitas', barrio: 'Pichincha', phone: '' }, ...p,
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
  it('keeps only available pets', () =>
    expect(ids(visiblePets(pets, { ...all, onlyAvailable: true }))).toEqual(['new', 'old']))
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
  })
  it('lists what is known', () => {
    expect(petFacts(pet({}))).toEqual(['Hembra', '2 años', 'Tamaño mediano'])
    expect(petFacts(pet({ sex: 'unknown', age: ' ', size: 'small' }))).toEqual(['Tamaño chico'])
  })
  it('writes pesos the Argentine way', () => expect(money(2500)).toBe('$2.500'))
})
