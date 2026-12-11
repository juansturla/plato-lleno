import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveMergeToken, takeMergeToken } from './merge'

let store: Map<string, string>
beforeEach(() => {
  store = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('merge token', () => {
  it('is kept until taken, then gone', () => {
    saveMergeToken('abc')
    expect(takeMergeToken()).toBe('abc')
    expect(takeMergeToken()).toBeNull()
  })
  it('is null when there is none', () => expect(takeMergeToken()).toBeNull())
  it('survives blocked storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => {} })
    expect(() => saveMergeToken('abc')).not.toThrow()
    expect(takeMergeToken()).toBeNull()
  })
})
