import { useSyncExternalStore } from 'react'
import { parseRoute } from './route'

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
export function useRoute() {
  return parseRoute(useSyncExternalStore(subscribe, () => window.location.hash))
}
export function go(hash: string) { window.location.hash = hash }
