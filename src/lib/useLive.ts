import { newId } from './id'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

/**
 * Loads data, then loads it again whenever one of `tables` changes (Realtime).
 * `key` identifies what is loaded; change it to load something else.
 *   const { data } = useLive(`pet:${id}`, ['pets', 'feedings'], () => loadPet(id))
 */
export function useLive<T>(key: string, tables: string[], load: () => Promise<T>) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key })
  const loadRef = useRef(load)
  useEffect(() => { loadRef.current = load })

  const reload = useCallback(async () => {
    try {
      const data = await loadRef.current()
      setState({ key, data })
    } catch (e) {
      setState((s) => ({ ...s, key, error: (e as { message?: string }).message ?? String(e) }))
    }
  }, [key])

  const tableList = tables.join(',')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const channel = supabase.channel(`live:${key}:${newId()}`)
    for (const table of tableList.split(',')) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        clearTimeout(timer)
        timer = setTimeout(() => void reload(), 150)
      })
    }
    // Load on subscribe, so nothing is missed between the first load and the subscription.
    channel.subscribe((status) => { if (status === 'SUBSCRIBED') void reload() })
    void reload()
    return () => { clearTimeout(timer); void supabase.removeChannel(channel) }
  }, [key, tableList, reload])

  const current = state.key === key ? state : undefined
  return { data: current?.data, error: current?.error, loading: !current?.data && !current?.error, reload }
}
