import type { FeedingStatus, Pet, PetStatus, RequestStatus, Species } from '../../lib/types'

export const SPECIES: Record<Species, string> = { dog: 'Perro', cat: 'Gato', other: 'Otro' }
export const SEX: Record<Pet['sex'], string> = { unknown: 'No sé', female: 'Hembra', male: 'Macho' }
export const SIZE: Record<Pet['size'], string> = { small: 'Chico', medium: 'Mediano', large: 'Grande' }
export const PET_STATUS: Record<PetStatus, string> = { available: 'En adopción', in_process: 'En conversación', in_treatment: 'En tratamiento', adopted: 'Adoptado' }
export const REQUEST_STATUS: Record<RequestStatus, string> = { pending: 'Pendiente', accepted: 'Aceptada', rejected: 'Rechazada', withdrawn: 'Cancelada' }
export const FEEDING_STATUS: Record<FeedingStatus, string> = {
  pending: 'En cola', dispensing: 'Sirviendo…', done: 'Servido', failed: 'No salió',
}

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
export const ars = (amount: number) => pesos.format(amount)

const day = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' })
export function ago(iso: string, now = new Date()) {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'recién'
  if (minutes < 60) return `hace ${minutes} min`
  if (minutes < 24 * 60) return `hace ${Math.floor(minutes / 60)} h`
  return day.format(new Date(iso))
}

export function friendlyError(e: unknown) {
  const message = (e as { message?: string } | undefined)?.message ?? ''
  if (message.includes('not_allowed')) return 'Esta solicitud no es de tu refugio.'
  if (message.includes('already_adopted')) return 'Esta mascota ya fue adoptada.'
  if (message.includes('already_decided')) return 'Esta solicitud ya estaba respondida.'
  if (/failed to fetch|load failed|networkerror/i.test(message)) return 'Parece que no hay conexión. Probá de nuevo.'
  return 'Algo salió mal. Probá de nuevo.'
}
