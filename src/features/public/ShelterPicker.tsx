import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Feeding, Pet, Shelter } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { sheltersByMeal } from './logic'
import { useNow } from './useNow'

type ShelterRow = Pick<Shelter, 'id' | 'name' | 'barrio'>

/** Who receives the donation, and the way to pick another shelter. */
export default function ShelterPicker({ shelter }: { shelter: ShelterRow & Pick<Shelter, 'description'> }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-label="Quién recibe tu donación" className="border-b border-line bg-paper px-5 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="text-sm text-muted">Tu donación es para</p>
        <button type="button" aria-expanded={open} aria-controls="other-shelters" onClick={() => setOpen(!open)}
          className="min-h-11 cursor-pointer text-sm font-semibold text-leaf underline">
          {open ? 'Cerrar la lista' : 'Elegir otro refugio'}
        </button>
      </div>
      <p className="text-lg leading-snug font-extrabold break-words">
        <a className="text-leaf underline" href={`#/refugio/${shelter.id}`}>{shelter.name}</a>
        {shelter.barrio && <span className="text-sm font-normal text-muted"> · {shelter.barrio}</span>}
      </p>
      {shelter.description && <p className="mt-0.5 line-clamp-1 sm:line-clamp-2 text-sm leading-snug break-words">{shelter.description}</p>}
      <div id="other-shelters" hidden={!open}>{open && <OtherShelters currentId={shelter.id} />}</div>
    </section>
  )
}

async function loadShelters() {
  // A day back is enough to count today's portions.
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const [shelters, pets, feedings] = await Promise.all([
    supabase.from('shelters').select('id, name, barrio'),
    supabase.from('pets').select('*'),
    supabase.from('feedings').select('*').gte('created_at', since).order('created_at', { ascending: false }),
  ])
  for (const r of [shelters, pets, feedings]) if (r.error) throw r.error
  return { loadedAt: Date.now(), shelters: shelters.data as ShelterRow[], pets: pets.data as Pet[], feedings: feedings.data as Feeding[] }
}

function OtherShelters({ currentId }: { currentId: string }) {
  const { data, error, reload } = useLive('shelters', ['pets', 'feedings'], loadShelters)
  const now = useNow(data?.loadedAt)

  if (!data && error) {
    return (
      <p role="alert" className="pt-2 text-sm">
        No pudimos cargar los refugios.{' '}
        <button type="button" className="min-h-11 cursor-pointer font-semibold underline" onClick={() => void reload()}>Reintentar</button>
      </p>
    )
  }
  if (!data) return <p role="status" className="pt-2 text-sm text-muted">Buscando refugios…</p>

  const others = sheltersByMeal(data.shelters.filter((s) => s.id !== currentId), data.pets, data.feedings, now)
  if (others.length === 0) return <p className="pt-2 text-sm text-muted">Por ahora no hay otros refugios.</p>
  return (
    <>
      <p className="mt-3 text-sm text-muted">Elegí uno y después a quién darle de comer.</p>
      <ul className="mt-2 grid max-h-72 gap-2 overflow-y-auto">
        {others.map((s) => (
          <li key={s.id}>
            <a href={`#/refugio/${s.id}`}
              className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-white px-3 py-2 -outline-offset-2 hover:border-ink">
              <span className="min-w-0">
                <span className="block leading-tight font-semibold break-words">{s.name}</span>
                {s.barrio && <span className="block text-sm text-muted">{s.barrio}</span>}
              </span>
              <span className={`shrink-0 text-right text-sm ${s.hungry ? 'font-semibold' : 'text-muted'}`}>
                {s.hungry === 0 ? 'Nadie por hoy' : `${s.hungry} ${s.hungry === 1 ? 'puede' : 'pueden'} comer`}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
