import { expect, it } from 'vitest'
import { newId } from './id'

it('makes unique ids that are safe in a file name', () => {
  const ids = Array.from({ length: 500 }, newId)
  expect(new Set(ids).size).toBe(500)
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{32}$/)
})
