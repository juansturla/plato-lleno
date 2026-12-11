export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Turns whatever the phone's camera gives into a JPEG of at most 1200 px, the right way up. */
export async function preparePhoto(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const { width, height } = fitWithin(image.width, image.height, 1200)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.fillStyle = '#fff' // JPEG has no transparency
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(image, 0, 0, width, height)
  image.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no blob'))), 'image/jpeg', 0.85))
}

/** The storage path of a photo this shelter uploaded (`<shelter>/<file>`), from its public URL. Null for anything else. */
export function storedPhotoPath(url: string | null, shelterId: string): string | null {
  const match = url?.match(/\/storage\/v1\/object\/public\/pet-photos\/([^/]+)\/([^/]+)$/)
  if (!match || match[1] !== shelterId || match[2].startsWith('.')) return null
  return `${match[1]}/${match[2]}`
}
