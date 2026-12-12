import { useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import type { Feeding, PetWithShelter, Shelter } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { telHref } from '../adopter/adoption'
import type { ImpactRow } from '../impact/impact'
import { byMeal, isServing, money, portionsToday, visiblePets } from './logic'
import { LoadError, PetCard } from './parts'
import Report from './Report'
import GiveBox from './GiveBox'
import LiveStream from './LiveStream'
import { DONATIONS_OPEN } from '../../lib/flags'
import { useNow } from './useNow'

async function loadShelter(id: string) {
  // A day back is enough to count today's portions.
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const [shelter, pets, feedings, stats] = await Promise.all([
    supabase.from('shelters').select('id, name, barrio, description, phone, has_feeder, accepts_donations, twitch_login, live_since').eq('id', id).maybeSingle(),
    supabase.from('pets').select('*, shelters(id, name, barrio, phone, has_feeder)').eq('shelter_id', id),
    supabase.from('feedings').select('*, pets!inner(shelter_id)').eq('pets.shelter_id', id)
      .gte('created_at', since).order('created_at', { ascending: false }),
    supabase.rpc('impact_stats'),
  ])
  // 22P02: the id in the link is not a uuid, so there is no such shelter.
  if (shelter.error?.code === '22P02') return { loadedAt: Date.now(), shelter: null, pets: [], feedings: [], stats: undefined }
  for (const r of [shelter, pets, feedings]) if (r.error) throw r.error
  return {
    loadedAt: Date.now(),
    shelter: shelter.data as Omit<Shelter, 'created_at' | 'status' | 'review_note'> | null,
    pets: pets.data as PetWithShelter[],
    feedings: feedings.data as Feeding[],
    // The page still works without the totals.
    stats: (stats.data as ImpactRow[] | null)?.find((r) => r.shelter_id === id),
  }
}

export default function ShelterPage({ id }: { id: string }) {
  const { data, error, reload } = useLive(`refugio:${id}`, ['pets', 'feedings', { table: 'shelters', filter: `id=eq.${id}` }], () => loadShelter(id))
  const now = useNow(data?.loadedAt)
  useEffect(() => { window.scrollTo(0, 0) }, [])

  // Donations are private, so Realtime can't announce the ones that don't feed anyone.
  useEffect(() => {
    const timer = setInterval(() => void reload(), 10_000)
    return () => clearInterval(timer)
  }, [reload])

  if (!data && error) return <LoadError what="este refugio" onRetry={() => void reload()} />
  if (!data) {
    return (
      <div role="status" className="mt-2 grid gap-6">
        <span className="sr-only">Cargando…</span>
        <div className="h-72 rounded-3xl bg-line motion-safe:animate-pulse" />
        <div className="h-64 rounded-2xl bg-line motion-safe:animate-pulse" />
      </div>
    )
  }

  const { shelter, pets, feedings, stats } = data
  if (!shelter) {
    return (
      <div className="card mt-6 grid justify-items-center gap-3 p-8 text-center">
        <p className="text-6xl" aria-hidden="true">🏠</p>
        <h1 className="text-2xl font-extrabold">No encontramos este refugio</h1>
        <p className="text-muted">Puede que el link esté mal o que ya no esté en Plato Lleno.</p>
        <a className="btn" href="#/">Ver todas las mascotas</a>
      </div>
    )
  }

  // With a feeder, pets are grouped by who can eat now; without one, by who still needs a home.
  const feeder = shelter.has_feeder
  const listed = visiblePets(pets, { species: 'all', size: 'all', onlyAvailable: false })
  const { hungry, rest } = feeder
    ? byMeal(pets, feedings, now)
    : { hungry: listed.filter((p) => p.status !== 'adopted'), rest: listed.filter((p) => p.status === 'adopted') }
  const next = feeder ? hungry[0] : undefined
  const cards = (list: PetWithShelter[]) => (
    <ul className="mt-3 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {list.map((pet) => (
        <li key={pet.id} className="pl-in min-w-0">
          <PetCard pet={pet} used={portionsToday(feedings, pet.id, now)} serving={isServing(feedings, pet.id, now)} />
        </li>
      ))}
    </ul>
  )

  return (
    <article>
      <a href="#/" className="inline-flex min-h-11 items-center font-semibold text-leaf">← Todas las mascotas</a>
      <header className="grid gap-6 rounded-3xl bg-ink p-6 text-paper sm:p-10 lg:grid-cols-[1.6fr_1fr] lg:items-end lg:gap-10">
        <div className="min-w-0">
          <p className="font-semibold text-feed">{['Refugio', shelter.barrio].filter(Boolean).join(' · ')}</p>
          <h1 className="mt-1 text-4xl leading-none font-extrabold tracking-tight text-balance break-words sm:text-6xl">{shelter.name}</h1>
          {shelter.description && <p className="mt-4 max-w-[60ch] text-lg leading-snug break-words whitespace-pre-line">{shelter.description}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            {next && (
              <a className="btn btn-feed min-h-14! w-full py-2 text-center text-lg break-words focus-visible:outline-feed sm:w-auto sm:px-8" href={`#/pet/${next.id}`}>
                Dale de comer a {next.name}
              </a>
            )}
            {shelter.phone && (
              <a className="inline-flex min-h-11 items-center font-semibold underline focus-visible:outline-feed" href={telHref(shelter.phone)}>
                <span aria-hidden="true">📞&nbsp;</span>{shelter.phone}
              </a>
            )}
          </div>
        </div>
        {stats && feeder && (
          <dl className="grid grid-cols-2 gap-5 border-t border-paper/25 pt-5 lg:border-t-0 lg:pt-0">
            <Stat value={money(stats.donated)} label="donados" />
            <Stat value={String(stats.meals)} label={stats.meals === 1 ? 'porción servida' : 'porciones servidas'} />
          </dl>
        )}
      </header>

      {shelter.twitch_login && (
        <div className="mt-6 max-w-2xl"><LiveStream shelter={shelter.name} login={shelter.twitch_login} live={shelter.live_since !== null} /></div>
      )}
      {DONATIONS_OPEN && shelter.accepts_donations && <div className="mt-6 max-w-xl"><GiveBox shelter={shelter} /></div>}
      {pets.length === 0 && (
        <div className="card mt-6 p-8 text-center">
          <h2 className="text-xl font-semibold">Este refugio todavía no cargó mascotas</h2>
          <a className="btn mt-4" href="#/">Ver todas las mascotas</a>
        </div>
      )}
      {hungry.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl font-extrabold">{feeder ? 'Pueden comer ahora' : 'Buscan familia'}</h2>
          <p className="text-muted">{feeder ? 'Elegí a quién llenarle el plato.' : 'Entrá a su ficha para pedir la adopción.'}</p>
          {cards(hungry)}
        </section>
      )}
      {rest.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl font-extrabold">{!feeder ? 'Ya tienen casa' : next ? 'Por hoy ya están' : 'Por hoy ya están todas'}</h2>
          <p className="text-muted">{feeder ? 'Ya comieron lo suyo o ya tienen casa.' : 'Gracias a las familias que les abrieron la puerta.'}</p>
          {cards(rest)}
        </section>
      )}
      <div className="mt-8"><Report type="shelter" id={shelter.id} what="este refugio" /></div>
    </article>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end">
      <dt className="text-sm">{label}</dt>
      <dd className="text-3xl font-extrabold tabular-nums">{value}</dd>
    </div>
  )
}
