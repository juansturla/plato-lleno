import type { AdoptionRequest } from '../../lib/types'

const isPending = (r: Pick<AdoptionRequest, 'status'>) => r.status === 'pending'

export const sortRequests = <T extends Pick<AdoptionRequest, 'status' | 'created_at'>>(list: T[]) =>
  list.toSorted((a, b) => Number(isPending(b)) - Number(isPending(a)) || b.created_at.localeCompare(a.created_at))

export const pendingCount = (list: Pick<AdoptionRequest, 'status'>[]) => list.filter(isPending).length

/** Archived pets are off the public site but kept, with their applications and donations. */
export function splitArchived<T extends { archived_at: string | null }>(pets: T[]) {
  return { listed: pets.filter((p) => !p.archived_at), archived: pets.filter((p) => p.archived_at) }
}
