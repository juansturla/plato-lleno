import { newId } from './id'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

/**
 * Loads data, then loads it again whenever one of `tables` changes (Realtime).
 * `key` identifies what is loaded; change it to load something else.
 * A table can carry a Realtime filter, to listen only to some rows: { table: 'pets', filter: 'id=in.(…)' }.
 *   const { data } = useLive(`pet:${id}`, ['pets', 'feedings'], () => loadPet(id))
 */
export type LiveTable = string | { table: string; filter?: string }

export function useLive<T>(key: string, tables: LiveTable[], load: () => Promise<T>) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key })
  const loadRef = useRef(load)
  const loadedKey = useRef<string | undefined>(undefined)
  useEffect(() => { loadRef.current = load })

  const reload = useCallback(async () => {
    try {
      const data = await loadRef.current()
      loadedKey.current = key
      setState({ key, data })
    } catch (e) {
      setState((s) => ({ ...s, key, error: (e as { message?: string }).message ?? String(e) }))
    }
  }, [key])

  // A string, so the subscription changes only when a table or filter does.
  const tableList = JSON.stringify(tables.map((t) => (typeof t === 'string' ? { table: t } : t)))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const channel = supabase.channel(`live:${key}:${newId()}`)
    for (const { table, filter } of JSON.parse(tableList) as { table: string; filter?: string }[]) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, () => {
        clearTimeout(timer)
        timer = setTimeout(() => void reload(), 150)
      })
    }
    // Load on subscribe, so nothing is missed between the first load and the subscription.
    channel.subscribe((status) => { if (status === 'SUBSCRIBED') void reload() })
    // A new filter for the same data (other rows on screen) needs no load before the subscription's own.
    if (loadedKey.current !== key) void reload()
    return () => { clearTimeout(timer); void supabase.removeChannel(channel) }
  }, [key, tableList, reload])

  const current = state.key === key ? state : undefined
  return { data: current?.data, error: current?.error, loading: !current?.data && !current?.error, reload }
}
