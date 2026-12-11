import type { PetStatus, RequestStatus } from '../../lib/types'

export const HOUSING = ['Casa con patio', 'Casa sin patio', 'Departamento con balcón', 'Departamento', 'Otro']

export type Application = { applicant_name: string; phone: string; housing: string; message: string }
export type ApplicationErrors = Partial<Record<keyof Application, string>>

/** Limits match the checks on adoption_requests. */
export function validateApplication(input: Application) {
  const values: Application = {
    applicant_name: input.applicant_name.trim(), phone: input.phone.trim(),
    housing: input.housing.trim(), message: input.message.trim(),
  }
  const errors: ApplicationErrors = {}
  if (!values.applicant_name) errors.applicant_name = 'Decinos tu nombre.'
  else if (values.applicant_name.length > 80) errors.applicant_name = 'Usá hasta 80 caracteres.'
  if (values.phone.length > 40 || values.phone.replace(/\D/g, '').length < 6) errors.phone = 'Escribí un teléfono para que el refugio te llame.'
  if (!values.housing || values.housing.length > 200) errors.housing = 'Contanos dónde viviría.'
  if (values.message.length > 1000) errors.message = 'Usá hasta 1000 caracteres.'
  return { values, errors }
}

export function applyError(error: { code?: string; message?: string }): { alreadyApplied: true } | { alreadyApplied?: false; message: string } {
  if (error.code === '23505') return { alreadyApplied: true }
  if (error.message === 'too_many') return { message: 'Por hoy ya mandaste muchas solicitudes. Probá de nuevo mañana.' }
  // The database refuses requests for a pet that is no longer available.
  if (error.code === '42501') return { message: 'Alguien llegó antes o ya no está disponible. Actualizá la página y fijate.' }
  return { message: 'No pudimos completar la adopción. Probá de nuevo.' }
}

export function statusInfo(status: RequestStatus, petName: string): { label: string; emoji: string; title: string; text: string; badge: string } {
  switch (status) {
    case 'pending': return {
      label: 'Pendiente', emoji: '⏳', title: 'Tu solicitud está en camino', badge: 'border-feed bg-feed/20',
      text: `El refugio la va a revisar y te llama si quiere conocerte. Apenas decida sobre ${petName}, lo vas a ver acá.`,
    }
    case 'accepted': return {
      label: 'Aceptada', emoji: '🎉', title: `¡${petName} se va a casa con vos!`, badge: 'border-leaf bg-leaf text-white',
      text: 'El refugio aceptó tu solicitud.',
    }
    case 'rejected': return {
      label: 'No aceptada', emoji: '💛', title: 'Esta vez no pudo ser',
      badge: 'text-muted', text: `El refugio no aceptó tu solicitud por ${petName}. Hay más animales esperando una familia.`,
    }
    case 'withdrawn': return {
      label: 'Cancelada', emoji: '↩️', title: 'Cancelaste esta solicitud',
      badge: 'text-muted', text: `Le avisamos al refugio que ya no buscás adoptar a ${petName}.`,
    }
  }
}

export function unavailableText(status: PetStatus, petName: string): string | null {
  if (status === 'adopted') return `${petName} ya encontró su familia. 💚`
  if (status === 'in_treatment') return `${petName} está en tratamiento. Cuando se recupere, vas a poder adoptar.`
  return null
}

export const telHref = (phone: string) => 'tel:' + (phone.trim().startsWith('+') ? '+' : '') + phone.replace(/\D/g, '')

export function sortApplications<T extends { status: RequestStatus; created_at: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) =>
    Number(b.status === 'accepted') - Number(a.status === 'accepted') || b.created_at.localeCompare(a.created_at))
}
