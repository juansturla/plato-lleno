import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { homeFor, saveAfterLogin, takeAfterLogin } from './afterLogin'

let store: Map<string, string>
beforeEach(() => {
  store = new Map()
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('afterLogin', () => {
  it('remembers a page once', () => {
    saveAfterLogin('#/pet/abc')
    expect(takeAfterLogin()).toBe('#/pet/abc')
    expect(takeAfterLogin()).toBeNull()
  })
  it.each(['https://evil.com', '//evil.com', 'javascript:alert(1)', '#pet', '', '#/login/adopter'])(
    'refuses %j', (value) => {
      store.set('afterLogin', value)
      expect(takeAfterLogin()).toBeNull()
    })
  it('survives blocked storage', () => {
    vi.stubGlobal('sessionStorage', { getItem() { throw new Error('x') }, setItem() { throw new Error('x') } })
    expect(() => saveAfterLogin('#/me')).not.toThrow()
    expect(takeAfterLogin()).toBeNull()
  })
})

describe('homeFor', () => {
  it('sends shelters to their dashboard, whatever was saved', () => {
    saveAfterLogin('#/pet/abc')
    expect(homeFor('shelter')).toBe('#/shelter')
    expect(takeAfterLogin()).toBeNull()
  })
  it('sends adopters back to the pet, or to the gallery', () => {
    saveAfterLogin('#/pet/abc')
    expect(homeFor('adopter')).toBe('#/pet/abc')
    expect(homeFor('adopter')).toBe('#/')
  })
})
