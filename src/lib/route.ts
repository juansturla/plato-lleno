import type { Role } from './types'

export type Route =
  | { page: 'gallery' } | { page: 'pet'; id: string } | { page: 'refugio'; id: string } | { page: 'login'; role: Role }
  | { page: 'shelter' } | { page: 'me' } | { page: 'impacto' } | { page: 'admin' } | { page: 'password' }
  | { page: 'privacidad' } | { page: 'terminos' } | { page: 'gracias' }

export function parseRoute(hash: string): Route {
  const [page, arg] = hash.replace(/^#\/?/, '').split('?')[0].split('/')
  if ((page === 'pet' || page === 'refugio') && arg) return { page, id: arg }
  if (page === 'login' && (arg === 'shelter' || arg === 'adopter')) return { page: 'login', role: arg }
  if (page === 'shelter' || page === 'me' || page === 'impacto' || page === 'admin' || page === 'password'
    || page === 'privacidad' || page === 'terminos' || page === 'gracias') return { page }
  return { page: 'gallery' }
}
