import { useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import type { Feeding, PetWithShelter } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { money, statusLabel } from '../public/logic'
import { FeedingText, LoadError, PetPhoto } from '../public/parts'
import { useNow } from '../public/useNow'
import { rankShelters, totals, type ImpactRow } from './impact'

async function load() {
  const [stats, pets, feedings] = await Promise.all([
    supabase.rpc('impact_stats'),
    supabase.from('pets').select('*, shelters(id, name, barrio, phone)').order('created_at'),
    supabase.from('feedings').select('*').order('created_at', { ascending: false }).limit(6),
  ])
  for (const r of [stats, pets, feedings]) if (r.error) throw r.error
  return {
    loadedAt: Date.now(), rows: stats.data as ImpactRow[],
    pets: pets.data as PetWithShelter[], feedings: feedings.data as Feeding[],
  }
}

export default function ImpactPage() {
  const { data, error, reload } = useLive('impact', ['pets', 'feedings'], load)
  const now = useNow(data?.loadedAt)

  // Donations are private, so Realtime can't announce the ones that don't feed anyone.
  useEffect(() => {
    const timer = setInterval(() => void reload(), 5000)
    return () => clearInterval(timer)
  }, [reload])

  if (!data) {
    return error
      ? <LoadError what="los números" onRetry={() => void reload()} />
      : <p className="py-16 text-center text-muted" role="status">Cargando…</p>
  }

  const t = totals(data.rows, data.pets)
  const petById = new Map(data.pets.map((p) => [p.id, p]))
  const recent = data.feedings.filter((f) => petById.has(f.pet_id))

  return (
    <>
      <section className="rounded-3xl bg-ink p-6 text-paper sm:p-10">
        <h1 className="font-semibold text-feed">Todo Plato Lleno, en vivo</h1>
        <p className="mt-2 text-5xl leading-none font-extrabold tracking-tight tabular-nums sm:text-8xl">{money(t.donated)}</p>
        <p className="mt-2 text-lg">donados en {t.donations} {t.donations === 1 ? 'donación' : 'donaciones'} (pagos simulados)</p>
        <dl className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
          <Stat value={t.meals} label="porciones servidas" />
          <Stat value={t.adopted} label={t.adopted === 1 ? 'adopción' : 'adopciones'} />
          <Stat value={t.waiting} label="esperan casa" />
          <Stat value={t.shelters} label={t.shelters === 1 ? 'refugio' : 'refugios'} />
        </dl>
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
        <section>
          <h2 className="text-2xl font-extrabold">Refugios</h2>
          {data.rows.length === 0 && <p className="mt-3 text-muted">Todavía no hay refugios.</p>}
          <ul className="mt-3 grid gap-3">
            {rankShelters(data.rows, data.pets).map((s) => (
              <li key={s.shelter_id}>
                <details className="card p-4">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <span className="min-w-0">
                      <span className="block text-xl font-extrabold break-words">{s.name}</span>
                      <span className="block text-sm text-muted">
                        {[s.barrio, plural(s.pets.length, 'mascota'), plural(s.adopted, 'adopción', 'adopciones'),
                          s.pending_requests > 0 && plural(s.pending_requests, 'solicitud', 'solicitudes')].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="sm:text-right">
                      <span className="block text-xl font-extrabold tabular-nums">{money(s.donated)}</span>
                      <span className="block text-sm text-muted">{plural(s.meals, 'porción', 'porciones')}</span>
                    </span>
                  </summary>
                  {s.pets.length === 0 ? <p className="mt-4 text-muted">Todavía no cargó mascotas.</p> : (
                    <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                      {s.pets.map(({ id }) => {
                        const pet = petById.get(id)!
                        return (
                          <li key={id}>
                            <a href={`#/pet/${id}`} className="flex items-center gap-3">
                              <PetPhoto pet={pet} className="size-12 shrink-0 rounded-full" emojiSize="text-2xl" />
                              <span><b className="block">{pet.name}</b><span className="text-sm text-muted">{statusLabel(pet)}</span></span>
                            </a>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </details>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-2xl font-extrabold">Últimas comidas</h2>
          <ol className="mt-3 grid gap-3" aria-live="polite" aria-relevant="additions">
            {recent.length === 0 && <li className="text-muted">Todavía nadie comió hoy.</li>}
            {recent.map((f) => {
              const pet = petById.get(f.pet_id)!
              return (
                <li key={f.id} className="card pl-in flex items-center gap-3 p-3">
                  <PetPhoto pet={pet} className="size-12 shrink-0 rounded-full" emojiSize="text-2xl" />
                  <FeedingText feeding={f} petName={pet.name} now={now} />
                </li>
              )
            })}
          </ol>
        </section>
      </div>
    </>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt>{label}</dt>
      <dd className="text-4xl font-extrabold tabular-nums">{value}</dd>
    </div>
  )
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
