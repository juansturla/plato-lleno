const FALLBACK = 'Algo salió mal. Probá de nuevo.'
const WAIT = 'Hubo demasiados intentos. Esperá un minuto y probá de nuevo.'
const TAKEN = 'Ya hay una cuenta con ese correo. Ingresá con tu contraseña: podés sumarle otro perfil.'

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'El correo y la contraseña no coinciden. Revisalos y probá de nuevo.',
  user_already_exists: TAKEN,
  email_exists: TAKEN,
  weak_password: 'Esa contraseña es muy fácil. Usá al menos 6 caracteres.',
  email_not_confirmed: 'Todavía falta confirmar tu cuenta. Buscá el mensaje que te mandamos por correo.',
  email_address_invalid: 'Ese correo no parece válido. Revisalo.',
  validation_failed: 'Revisá el correo y la contraseña.',
  over_request_rate_limit: WAIT,
  over_email_send_rate_limit: WAIT,
}

export function authErrorMessage(error: unknown): string {
  const { code, name } = (error ?? {}) as { code?: string; name?: string }
  if (name === 'AuthRetryableFetchError' || name === 'TypeError') return 'No hay conexión. Revisá internet y probá de nuevo.'
  return MESSAGES[code ?? ''] ?? FALLBACK
}

export type AuthValues = { name: string; email: string; password: string }
export type AuthErrors = Partial<Record<keyof AuthValues, string>>

export function validateAuth({ name, email, password }: AuthValues, isSignUp: boolean): AuthErrors {
  const errors: AuthErrors = {}
  if (isSignUp && !name.trim()) errors.name = 'Decinos tu nombre.'
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = 'Escribí un correo válido.'
  if (!password) errors.password = 'Escribí tu contraseña.'
  else if (isSignUp && password.length < 6) errors.password = 'Usá al menos 6 caracteres.'
  return errors
}
