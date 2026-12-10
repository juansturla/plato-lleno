import { describe, expect, it } from 'vitest'
import { authErrorMessage, validateAuth } from './auth'

describe('authErrorMessage', () => {
  it.each([
    ['invalid_credentials', /no coinciden/],
    ['user_already_exists', /ya hay una cuenta/i],
    ['email_exists', /ya hay una cuenta/i],
    ['weak_password', /contraseña/],
    ['email_not_confirmed', /correo/],
    ['email_address_invalid', /correo/],
    ['over_request_rate_limit', /minuto/],
    ['over_email_send_rate_limit', /minuto/],
  ])('explains %s', (code, text) => expect(authErrorMessage({ code })).toMatch(text))
  it('spots a lost connection', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/conexión/)
    expect(authErrorMessage(new TypeError('Failed to fetch'))).toMatch(/conexión/)
  })
  it('has a fallback that hides the raw error', () => {
    expect(authErrorMessage({ code: 'odd', message: 'boom' })).toBe('Algo salió mal. Probá de nuevo.')
    expect(authErrorMessage(null)).toBe('Algo salió mal. Probá de nuevo.')
  })
})

describe('validateAuth', () => {
  const ok = { name: 'Ana', email: 'ana@mail.com', password: 'secreta' }
  it('accepts good values', () => expect(validateAuth(ok, true)).toEqual({}))
  it('needs a name only to sign up', () => {
    expect(validateAuth({ ...ok, name: ' ' }, true)).toHaveProperty('name')
    expect(validateAuth({ ...ok, name: ' ' }, false)).toEqual({})
  })
  it('needs an email', () => expect(validateAuth({ ...ok, email: 'ana' }, false)).toHaveProperty('email'))
  it('needs 6 characters to sign up, any to sign in', () => {
    expect(validateAuth({ ...ok, password: '12345' }, true)).toHaveProperty('password')
    expect(validateAuth({ ...ok, password: '12345' }, false)).toEqual({})
    expect(validateAuth({ ...ok, password: '' }, false)).toHaveProperty('password')
  })
})
