/** The date of the current privacy policy and terms. Applications and shelters accepted the version in force when they were sent. */
export const LEGAL_UPDATED = '11 de diciembre de 2026'

export function consentError(accepted: boolean, what: 'application' | 'shelter'): string {
  if (accepted) return ''
  return what === 'application'
    ? 'Para mandar la solicitud, aceptá la política de privacidad.'
    : 'Para sumar tu refugio, aceptá los términos y la política de privacidad.'
}

/** Where people write about their data (VITE_CONTACT_EMAIL). Null until it is set. */
export function contactEmail(configured: string | undefined): string | null {
  const email = configured?.trim()
  return email && /^\S+@\S+\.\S+$/.test(email) ? email : null
}

export const exportFileName = (date: Date) => `plato-lleno-mis-datos-${date.toISOString().slice(0, 10)}.json`

export function deleteError(error: { message?: string }): string {
  if (error.message === 'has_shelter') return 'Tu cuenta tiene un refugio: para cerrarlo, escribinos al correo de la política de privacidad.'
  return 'No pudimos borrar tu cuenta. Probá de nuevo.'
}
