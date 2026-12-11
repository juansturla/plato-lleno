import { useCallback, useEffect, useState } from 'react'
import { newId } from '../../lib/id'
import type { Route } from '../../lib/route'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import type { Pet, Shelter } from '../../lib/types'
import { adoptionWatcher, showsAdoption } from './adoptions'

type Owner = Pick<Shelter, 'id' | 'name'>
export type Adoption = { pet: Pet; shelter?: Owner }

const RETRY_MS = 3000

/** The adoptions to celebrate on this page, oldest first, and a way to finish the first one. */
export function useAdoptions(route: Route) {
  const [watcher] = useState(adoptionWatcher)
  // The viewer's shelter, for the dashboard: load again when who is signed in changes.
  const viewer = useSession().profiles.shelter?.id
  const [myShelter, setMyShelter] = useState<string | null>(null)
  const [queue, setQueue] = useState<Adoption[]>([])

  useEffect(() => {
    let active = true
    let retry: ReturnType<typeof setTimeout> | undefined
    let latest = 0
    const shelters = new Map<string, Owner>()

    async function load() {
      clearTimeout(retry)
      const mine = ++latest
      const loaded = watcher.startLoad()
      const [pets, owners, own] = await Promise.all([
        supabase.from('pets').select('id, status, shelter_id'),
        supabase.from('shelters').select('id, name'),
        viewer ? supabase.rpc('my_shelter_id') : Promise.resolve({ data: null }),
      ])
      if (!active || mine !== latest) return
      setMyShelter((own.data as string | null) ?? null)
      for (const s of (owners.data ?? []) as Owner[]) shelters.set(s.id, s)
      if (pets.data) loaded(pets.data as Pick<Pet, 'id' | 'status' | 'shelter_id'>[])
      if (pets.error || owners.error) retry = setTimeout(() => void load(), RETRY_MS)
    }

    async function celebrate(pet: Pet) {
      let shelter = shelters.get(pet.shelter_id)
      if (!shelter) { // a shelter that joined after the load
        const { data } = await supabase.from('shelters').select('id, name').eq('id', pet.shelter_id).maybeSingle()
        shelter = (data as Owner | null) ?? undefined
        if (shelter) shelters.set(shelter.id, shelter)
      }
      if (active) setQueue((q) => [...q, { pet, shelter }])
    }

    const channel = supabase.channel(`adoptions:${newId()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pets' }, (change) => {
        if (change.eventType === 'DELETE') watcher.removed((change.old as Pet).id)
        else if (watcher.changed(change.new as Pet)) void celebrate(change.new as Pet)
      })
      // Also runs after every reconnection: what happened in between is old news.
      .subscribe((status) => { if (active && status === 'SUBSCRIBED') void load() })
    void load()

    // To look at it without adopting anyone: dispatchEvent(new CustomEvent('dev:celebrate', { detail: 'Luna' }))
    const pretend = async (e: Event) => {
      const { data } = await supabase.from('pets').select('*').eq('name', (e as CustomEvent<string>).detail).limit(1)
      if (data?.[0]) void celebrate(data[0] as Pet)
    }
    if (import.meta.env.DEV) window.addEventListener('dev:celebrate', pretend)

    return () => {
      active = false
      clearTimeout(retry)
      if (import.meta.env.DEV) window.removeEventListener('dev:celebrate', pretend)
      void supabase.removeChannel(channel)
    }
  }, [watcher, viewer])

  const wanted = queue.filter(({ pet, shelter }) => showsAdoption(
    route,
    { shelterId: pet.shelter_id, mine: !!shelter && shelter.id === myShelter },
    { shelterOf: watcher.shelterOf },
  ))
  // Drop what this page doesn't show, so it doesn't turn up later on another one.
  if (wanted.length < queue.length) setQueue(wanted)

  const finish = useCallback((done: Adoption) => setQueue((q) => q.filter((a) => a !== done)), [])
  return { current: wanted[0] as Adoption | undefined, finish }
}
