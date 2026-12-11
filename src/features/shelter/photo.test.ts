import { describe, expect, it } from 'vitest'
import { fitWithin, storedPhotoPath } from './photo'

describe('fitWithin', () => {
  it('shrinks the longest side to the limit', () => {
    expect(fitWithin(4000, 3000, 1200)).toEqual({ width: 1200, height: 900 })
    expect(fitWithin(3000, 4000, 1200)).toEqual({ width: 900, height: 1200 })
  })
  it('never enlarges', () => expect(fitWithin(800, 600, 1200)).toEqual({ width: 800, height: 600 }))
  it('keeps at least one pixel', () => expect(fitWithin(10000, 1, 1200)).toEqual({ width: 1200, height: 1 }))
})

describe('storedPhotoPath', () => {
  const base = 'https://x.supabase.co/storage/v1/object/public/pet-photos'
  it('finds an uploaded photo of this shelter', () => {
    expect(storedPhotoPath(`${base}/s1/abc.jpg`, 's1')).toBe('s1/abc.jpg')
  })
  it('leaves alone anything else', () => {
    expect(storedPhotoPath(null, 's1')).toBeNull()
    expect(storedPhotoPath(`${base}/s2/abc.jpg`, 's1')).toBeNull()
    expect(storedPhotoPath('https://x.supabase.co/storage/v1/object/public/other/s1/abc.jpg', 's1')).toBeNull()
    expect(storedPhotoPath('/photos/perro.jpg', 's1')).toBeNull()
    expect(storedPhotoPath(`${base}/s1/../s2/abc.jpg`, 's1')).toBeNull()
    expect(storedPhotoPath(`${base}/s1/sub/abc.jpg`, 's1')).toBeNull()
  })
})
