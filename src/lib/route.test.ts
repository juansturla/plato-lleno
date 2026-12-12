import { describe, expect, it } from 'vitest'
import { parseRoute } from './route'

describe('parseRoute', () => {
  it('opens the gallery by default', () => {
    expect(parseRoute('')).toEqual({ page: 'gallery' })
    expect(parseRoute('#/nope')).toEqual({ page: 'gallery' })
  })
  it('opens a pet by id', () => expect(parseRoute('#/pet/abc')).toEqual({ page: 'pet', id: 'abc' }))
  it('needs an id for a pet', () => expect(parseRoute('#/pet/')).toEqual({ page: 'gallery' }))
  it('opens a shelter by id', () => {
    expect(parseRoute('#/refugio/abc')).toEqual({ page: 'refugio', id: 'abc' })
    expect(parseRoute('#/refugio/')).toEqual({ page: 'gallery' })
  })
  it('opens each sign-in', () => {
    expect(parseRoute('#/login/shelter')).toEqual({ page: 'login', role: 'shelter' })
    expect(parseRoute('#/login/adopter')).toEqual({ page: 'login', role: 'adopter' })
    expect(parseRoute('#/login/admin')).toEqual({ page: 'gallery' })
  })
  it('ignores a query after the path', () => expect(parseRoute('#/pet/abc?x=1')).toEqual({ page: 'pet', id: 'abc' }))
  it('opens the private pages', () => {
    expect(parseRoute('#/shelter')).toEqual({ page: 'shelter' })
    expect(parseRoute('#/impacto')).toEqual({ page: 'impacto' })
    expect(parseRoute('#/me')).toEqual({ page: 'me' })
    expect(parseRoute('#/admin')).toEqual({ page: 'admin' })
    expect(parseRoute('#/password')).toEqual({ page: 'password' })
    expect(parseRoute('#/privacidad')).toEqual({ page: 'privacidad' })
    expect(parseRoute('#/terminos')).toEqual({ page: 'terminos' })
    expect(parseRoute('#/gracias?d=abc')).toEqual({ page: 'gracias' })
  })
})
