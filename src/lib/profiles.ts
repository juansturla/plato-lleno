import type { Profile, Role } from './types'

/** One login can hold a shelter profile, an adopter profile, or both. */
export type Profiles = Record<Role, Profile | null>

export const byRole = (rows: Profile[]): Profiles => ({
  shelter: rows.find((p) => p.role === 'shelter') ?? null,
  adopter: rows.find((p) => p.role === 'adopter') ?? null,
})
