import { describe, expect, it } from 'vitest'
import { consentError, contactEmail, deleteError, exportFileName } from './legal'

describe('consentError', () => {
  it('asks to accept before sending', () => {
    expect(consentError(false, 'application')).toBe('Para mandar la solicitud, aceptá la política de privacidad.')
    expect(consentError(false, 'shelter')).toBe('Para sumar tu refugio, aceptá los términos y la política de privacidad.')
  })
  it('is fine once accepted', () => expect(consentError(true, 'application')).toBe(''))
})

describe('contactEmail', () => {
  it('uses the configured address', () => expect(contactEmail('hola@platolleno.ar')).toBe('hola@platolleno.ar'))
  it('says so when none is configured', () => {
    expect(contactEmail(undefined)).toBeNull()
    expect(contactEmail(' ')).toBeNull()
    expect(contactEmail('no es un correo')).toBeNull()
  })
})

describe('exportFileName', () => {
  it('names the download by date', () => expect(exportFileName(new Date('2026-12-11T15:00:00Z'))).toBe('plato-lleno-mis-datos-2026-12-11.json'))
})

describe('deleteError', () => {
  it('sends a shelter to write to us', () => expect(deleteError({ message: 'has_shelter' })).toMatch(/refugio/))
  it('has a fallback', () => expect(deleteError({ message: 'boom' })).toBe('No pudimos borrar tu cuenta. Probá de nuevo.'))
})
