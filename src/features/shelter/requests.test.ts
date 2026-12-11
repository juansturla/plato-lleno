import { describe, expect, it } from 'vitest'
import { fundTotal, pendingCount, sortRequests, splitArchived } from './requests'

const r = (id: string, status: 'pending' | 'accepted' | 'rejected', created_at: string) => ({ id, status, created_at })
const list = [
  r('old-done', 'rejected', '2026-12-01T10:00:00Z'), r('old', 'pending', '2026-12-02T10:00:00Z'),
  r('done', 'accepted', '2026-12-09T10:00:00Z'), r('new', 'pending', '2026-12-08T10:00:00Z'),
]

describe('requests', () => {
  it('puts pending first, newest first in each group', () =>
    expect(sortRequests(list).map((x) => x.id)).toEqual(['new', 'old', 'done', 'old-done']))
  it('leaves the original list alone', () => { sortRequests(list); expect(list[0].id).toBe('old-done') })
  it('counts pending', () => expect(pendingCount(list)).toBe(2))
})

describe('fundTotal', () => {
  it('adds only what went to the fund', () => expect(fundTotal([
    { outcome: 'fund', amount: 500 }, { outcome: 'feeding', amount: 900 }, { outcome: 'fund', amount: 100 },
  ])).toBe(600))
  it('is zero without donations', () => expect(fundTotal([])).toBe(0))
})

describe('splitArchived', () => {
  const pets = [{ id: 'a', archived_at: null }, { id: 'b', archived_at: '2026-12-11T10:00:00Z' }, { id: 'c', archived_at: null }]
  it('separates listed and archived pets, keeping their order', () => expect(splitArchived(pets)).toEqual({
    listed: [pets[0], pets[2]], archived: [pets[1]],
  }))
})
