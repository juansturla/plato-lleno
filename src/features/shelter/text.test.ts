import { describe, expect, it } from 'vitest'
import { ago, ars, friendlyError } from './text'

describe('ars', () => {
  it('formats pesos without cents', () => expect(ars(1234567).replace(/\s/g, ' ')).toBe('$ 1.234.567'))
})

describe('ago', () => {
  const now = new Date('2026-12-10T15:00:00Z')
  it('says how long ago', () => {
    expect(ago('2026-12-10T14:59:40Z', now)).toBe('recién')
    expect(ago('2026-12-10T14:55:00Z', now)).toBe('hace 5 min')
    expect(ago('2026-12-10T12:00:00Z', now)).toBe('hace 3 h')
  })
  it('gives the date after a day', () => expect(ago('2026-12-08T15:00:00Z', now)).toMatch(/8.*dic/))
  it('copes with a clock slightly behind', () => expect(ago('2026-12-10T15:00:09Z', now)).toBe('recién'))
})

describe('friendlyError', () => {
  it('explains the errors of deciding', () => {
    expect(friendlyError({ message: 'not_allowed' })).toMatch(/no es de tu refugio/)
    expect(friendlyError({ message: 'already_adopted' })).toMatch(/ya fue adoptad/)
    expect(friendlyError({ message: 'already_decided' })).toMatch(/ya estaba respondida/)
  })
  it('explains a lost connection', () => {
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/conexión/)
    expect(friendlyError({ message: 'TypeError: Load failed' })).toMatch(/conexión/)
  })
  it('never shows a technical message', () => {
    for (const e of [{ message: 'relation "pets" does not exist' }, undefined, 'x'])
      expect(friendlyError(e)).toBe('Algo salió mal. Probá de nuevo.')
  })
})
