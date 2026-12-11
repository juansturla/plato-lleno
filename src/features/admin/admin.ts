import type { ShelterStatus } from '../../lib/types'

export type Decision = 'approve' | 'reject' | 'suspend' | 'restore'
export type DecisionInfo = { decision: Decision; label: string; needsNote: boolean; danger: boolean }

export const SHELTER_STATUS: Record<ShelterStatus, string> = {
  pending: 'Por revisar', approved: 'Aprobado', rejected: 'Rechazado', suspended: 'Suspendido',
}

const DECISIONS: Record<Decision, DecisionInfo> = {
  approve: { decision: 'approve', label: 'Aprobar', needsNote: false, danger: false },
  reject: { decision: 'reject', label: 'Rechazar', needsNote: true, danger: true },
  suspend: { decision: 'suspend', label: 'Suspender', needsNote: true, danger: true },
  restore: { decision: 'restore', label: 'Volver a publicar', needsNote: false, danger: false },
}

/** Same transitions as review_shelter in the database. */
export function decisionsFor(status: ShelterStatus): DecisionInfo[] {
  const allowed: Record<ShelterStatus, Decision[]> = {
    pending: ['approve', 'reject'], rejected: ['approve'], approved: ['suspend'], suspended: ['restore'],
  }
  return allowed[status].map((d) => DECISIONS[d])
}

export function noteError(note: string, needed: boolean): string | null {
  if (needed && !note.trim()) return 'Escribí el motivo: lo ve el refugio.'
  if (note.trim().length > 500) return 'Usá hasta 500 letras.'
  return null
}

/** Admins confirm with an authenticator app: set one up the first time, then enter its code. */
export function mfaStep(factors: { factor_type: string; status: string }[]): 'enroll' | 'verify' {
  return factors.some((f) => f.factor_type === 'totp' && f.status === 'verified') ? 'verify' : 'enroll'
}

const ACTIONS: Record<string, string> = {
  approve_shelter: 'Aprobó un refugio', reject_shelter: 'Rechazó un refugio', suspend_shelter: 'Suspendió un refugio',
  restore_shelter: 'Volvió a publicar un refugio', hide_pet: 'Ocultó una publicación', unhide_pet: 'Volvió a mostrar una publicación',
  suspend_user: 'Suspendió una cuenta', restore_user: 'Reactivó una cuenta', resolve_report: 'Cerró un reporte',
}
export const actionLabel = (action: string) => ACTIONS[action] ?? action
