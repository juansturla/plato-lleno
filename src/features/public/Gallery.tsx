import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Feeding, PetWithShelter } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import Bowl from './Bowl'
import { isServing, portionsToday, visiblePets, type Filters } from './logic'
import { FeedingText, LoadError, PetPhoto, Portions, StatusBadge } from './parts'
import { useNow } from './useNow'

const NO_FILTERS: Filters = { species: 'all', size: 'all', onlyAvailable: false }
const SPECIES = [['all', 'Todos'], ['dog', 'Perros'], ['cat', 'Gatos'], ['other', 'Otros']] as const

async function loadGallery() {
  const [pets, feedings] = await Promise.all([
    supabase.from('pets').select('*, shelters(id, name, barrio, phone)'),
    supabase.from('feedings').select('*').order('created_at', { ascending: false }).limit(500),
  ])
  if (pets.error) throw pets.error
  if (feedings.error) throw feedings.error
  return { loadedAt: Date.now(), pets: pets.data as PetWithShelter[], feedings: feedings.data as Feeding[] }
}

export default function Gallery() {
  const { data, error, reload } = useLive('gallery', ['pets', 'feedings'], loadGallery)
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const now = useNow(data?.loadedAt)

  const pets = data?.pets ?? []
  const feedings = data?.feedings ?? []
  const shown = visiblePets(pets, filters)

  return (
    <>
      <Hero pets={pets} feedings={feedings} loading={!data} now={now} />

      {data && pets.length > 0 && <FilterBar filters={filters} onChange={setFilters} />}

      {!data && error && <LoadError what="las mascotas" onRetry={() => void reload()} />}
      {!data && !error && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4" role="status">
          <span className="sr-only">Cargando mascotas…</span>
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] rounded-2xl bg-line motion-safe:animate-pulse" />)}
        </div>
      )}

      {data && pets.length === 0 && (
        <div className="card mt-6 grid justify-items-center gap-3 p-8 text-center">
          <p className="text-xl font-semibold">Todavía no hay mascotas por acá</p>
          <p className="text-muted">¿Tenés un refugio en Rosario? Sumá la primera.</p>
          <a className="btn" href="#/login/shelter">Soy refugio</a>
        </div>
      )}
      {data && pets.length > 0 && shown.length === 0 && (
        <div className="card mt-4 grid justify-items-center gap-3 p-8 text-center" role="status">
          <p className="text-lg font-semibold">Ninguna mascota coincide con esos filtros</p>
          <button className="btn btn-ghost" onClick={() => setFilters(NO_FILTERS)}>Ver todas</button>
        </div>
      )}

      <ul className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
        {shown.map((pet) => (
          <li key={pet.id} className="pl-in min-w-0">
            <PetCard pet={pet} used={portionsToday(feedings, pet.id, now)} serving={isServing(feedings, pet.id, now)} />
          </li>
        ))}
      </ul>
    </>
  )
}

function Hero({ pets, feedings, loading, now }: { pets: PetWithShelter[]; feedings: Feeding[]; loading: boolean; now: Date }) {
  const petById = new Map(pets.map((p) => [p.id, p]))
  const waiting = pets.filter((p) => p.status !== 'adopted')
  const total = waiting.reduce((sum, p) => sum + p.daily_portions, 0)
  const used = waiting.reduce((sum, p) => sum + portionsToday(feedings, p.id, now), 0)
  const known = feedings.filter((f) => petById.has(f.pet_id)).slice(0, 4)
  const pouring = waiting.some((p) => isServing(feedings, p.id, now))

  return (
    <section className="overflow-hidden rounded-3xl bg-feed">
      <div className="grid items-center gap-4 p-6 pb-5 sm:grid-cols-[1.25fr_1fr] sm:p-10">
        <div>
          <h1 className="text-[2.6rem] leading-[0.95] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-7xl">
            Un toque tuyo llena un plato.
          </h1>
          <p className="mt-4 max-w-[38ch] text-lg leading-snug">
            Doná desde acá y la comida cae en el refugio, al toque. O llevate a alguien a casa.
          </p>
        </div>
        <div className="mx-auto w-full max-w-52 pt-16 sm:max-w-none sm:pt-8">
          <Bowl fill={total ? used / total : 0} dropKey={known[0]?.id} pouring={pouring} className="w-full" />
          <p className="mt-2 text-center font-semibold">
            {loading ? ' ' : total ? `${used} de ${total} porciones hoy` : 'Hoy el plato espera'}
          </p>
        </div>
      </div>

      <div className="bg-ink px-6 py-5 text-paper sm:px-10">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-feed">
          <span className="pl-live size-2.5 rounded-full bg-feed" aria-hidden="true" />
          En vivo
        </h2>
        {known.length === 0 ? (
          <p className="mt-3 min-h-11">{loading ? 'Mirando quién está comiendo…' : 'Todavía nadie comió hoy. Elegí una mascota y dale la primera porción.'}</p>
        ) : (
          <ol className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite" aria-relevant="additions">
            {known.map((f, i) => {
              const pet = petById.get(f.pet_id)!
              return (
                <li key={f.id} className={`pl-in ${i === 3 ? 'hidden sm:block' : ''}`}>
                  <a href={`#/pet/${pet.id}`}
                    className="pl-flash -m-2 flex items-center gap-3 rounded-2xl p-2 focus-visible:outline-feed">
                    <PetPhoto pet={pet} className="size-12 shrink-0 rounded-full" emojiSize="text-2xl" />
                    <FeedingText feeding={f} petName={pet.name} now={now} />
                  </a>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </section>
  )
}

function FilterBar({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  return (
    <div className="mt-8">
      <h2 className="text-2xl font-extrabold">¿A quién le toca hoy?</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex gap-1.5" role="group" aria-label="Especie">
          {SPECIES.map(([value, text]) => {
            const on = filters.species === value
            return (
              <button key={value} aria-pressed={on} onClick={() => onChange({ ...filters, species: value })}
                className={`min-h-11 cursor-pointer rounded-full border px-3.5 font-semibold ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white'}`}>
                {text}
              </button>
            )
          })}
        </div>
        <select aria-label="Tamaño" value={filters.size} className="field w-auto! rounded-full! font-semibold"
          onChange={(e) => onChange({ ...filters, size: e.target.value as Filters['size'] })}>
          <option value="all">Todo tamaño</option>
          <option value="small">Chico</option>
          <option value="medium">Mediano</option>
          <option value="large">Grande</option>
        </select>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
          <input type="checkbox" className="size-5 accent-leaf" checked={filters.onlyAvailable}
            onChange={(e) => onChange({ ...filters, onlyAvailable: e.target.checked })} />
          Solo disponibles
        </label>
      </div>
    </div>
  )
}

function PetCard({ pet, used, serving }: { pet: PetWithShelter; used: number; serving: boolean }) {
  return (
    <a href={`#/pet/${pet.id}`}
      className={`group card flex h-full flex-col overflow-hidden transition-shadow duration-300 hover:shadow-lg ${serving ? 'ring-4 ring-feed' : ''}`}>
      <div className="relative overflow-hidden">
        <PetPhoto pet={pet} alt={`Foto de ${pet.name}`}
          className="aspect-square w-full transition-transform duration-500 motion-safe:group-hover:scale-105" />
        <span className="absolute top-2 left-2"><StatusBadge pet={pet} /></span>
        {serving && (
          <span className="absolute inset-x-0 bottom-0 bg-feed py-1.5 text-center font-semibold">
            <span className="pl-live" aria-hidden="true">🥣</span> ¡Le están sirviendo!
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <div>
          <h3 className="text-xl leading-tight font-extrabold break-words sm:text-2xl">{pet.name}</h3>
          <p className="text-sm text-muted">{[pet.shelters.barrio, pet.shelters.name].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="mt-auto">
          {pet.status === 'adopted' ? <p className="text-sm text-muted">Ya tiene casa</p> : <Portions used={used} total={pet.daily_portions} />}
        </div>
      </div>
    </a>
  )
}
