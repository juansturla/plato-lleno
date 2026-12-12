import { useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import type { Feeding } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { DONATIONS_OPEN } from '../../lib/flags'
import AdoptBox from '../adopter/AdoptBox'
import type { PetToFeed } from './DonateBox'
import GiveBox from './GiveBox'
import DonationsSoon from './DonationsSoon'
import Report from './Report'
import { petFacts } from './logic'
import { FeedingText, LoadError, PetPhoto, StatusBadge } from './parts'
import { useNow } from './useNow'

async function loadPet(id: string) {
  const [pet, feedings] = await Promise.all([
    supabase.from('pets').select('*, shelters(id, name, barrio, phone, description, has_feeder, accepts_donations, twitch_login, live_since)').eq('id', id).maybeSingle(),
    supabase.from('feedings').select('*').eq('pet_id', id).order('created_at', { ascending: false }).limit(50),
  ])
  // 22P02: the id in the link is not a uuid, so there is no such pet.
  if (pet.error?.code === '22P02') return { loadedAt: Date.now(), pet: null, feedings: [] }
  if (pet.error) throw pet.error
  if (feedings.error) throw feedings.error
  return { loadedAt: Date.now(), pet: pet.data as PetToFeed | null, feedings: feedings.data as Feeding[] }
}

export default function PetPage({ id }: { id: string }) {
  const { data, error, reload } = useLive(`pet:${id}`, ['pets', 'feedings', 'shelters'], () => loadPet(id))
  const now = useNow(data?.loadedAt)
  useEffect(() => { window.scrollTo(0, 0) }, [])

  if (!data && error) return <LoadError what="esta mascota" onRetry={() => void reload()} />
  if (!data) {
    return (
      <div role="status" className="mt-2 grid gap-6 md:grid-cols-[1.15fr_1fr]">
        <span className="sr-only">Cargando…</span>
        <div className="aspect-square rounded-3xl bg-line motion-safe:animate-pulse" />
        <div className="h-96 rounded-2xl bg-line motion-safe:animate-pulse" />
      </div>
    )
  }

  const { pet, feedings } = data
  if (!pet) {
    return (
      <div className="card mt-6 grid justify-items-center gap-3 p-8 text-center">
        <p className="text-6xl" aria-hidden="true">🐾</p>
        <h1 className="text-2xl font-extrabold">No encontramos a esta mascota</h1>
        <p className="text-muted">Puede que el refugio la haya sacado de la lista.</p>
        <a className="btn" href="#/">Ver todas las mascotas</a>
      </div>
    )
  }

  const { shelters: shelter } = pet
  return (
    <article>
      <a href="#/" className="inline-flex min-h-11 items-center font-semibold text-leaf">← Todas las mascotas</a>
      <div className="grid items-start gap-6 md:grid-cols-[1.15fr_1fr] md:grid-rows-[auto_1fr] md:gap-8">
        <header className="min-w-0">
          <div className="relative overflow-hidden rounded-3xl">
            <PetPhoto pet={pet} alt={`Foto de ${pet.name}`} className="aspect-[4/3] w-full md:aspect-square" emojiSize="text-9xl" />
            <span className="absolute top-3 left-3"><StatusBadge pet={pet} /></span>
          </div>
          <h1 className="mt-5 text-5xl leading-none font-extrabold tracking-tight break-words sm:text-6xl">{pet.name}</h1>
          <ul className="mt-3 flex flex-wrap gap-2">
            {petFacts(pet).map((fact) => <li key={fact} className="chip">{fact}</li>)}
          </ul>
        </header>

        <div className="grid min-w-0 gap-5 md:col-start-2 md:row-span-2 md:row-start-1">
          <AdoptBox pet={pet} />
          {/* Donations go to the shelter, so they're offered even once this pet is adopted.
              DonateBox (the feeder's) waits for the feeder to come back. */}
          {DONATIONS_OPEN && pet.shelters.accepts_donations
            ? <GiveBox shelter={pet.shelters} pet={pet} />
            : <DonationsSoon pet={pet} />}
        </div>

        <div className="grid min-w-0 gap-6">
          {pet.story && (
            <section>
              <h2 className="text-xl font-extrabold">Su historia</h2>
              <p className="mt-2 max-w-[65ch] text-lg leading-relaxed break-words whitespace-pre-line">{pet.story}</p>
            </section>
          )}
          <section>
            <h2 className="text-xl font-extrabold">Vive en <a className="text-leaf underline" href={`#/refugio/${shelter.id}`}>{shelter.name}</a></h2>
            <p className="mt-1 text-muted">
              {[shelter.barrio, 'Rosario'].filter(Boolean).join(', ')}
              {shelter.phone && <> · <a className="font-semibold text-leaf underline" href={`tel:${shelter.phone.replace(/[^\d+]/g, '')}`}>{shelter.phone}</a></>}
            </p>
            {shelter.twitch_login && shelter.live_since && (
              <a className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-leaf underline" href={`#/refugio/${shelter.id}`}>
                <span className="pl-live size-2.5 rounded-full bg-alert" aria-hidden="true" />
                {shelter.name} está en vivo: miralo
              </a>
            )}
          </section>
          <Report type="pet" id={pet.id} what="esta publicación" />
          {feedings.length > 0 && (
            <section>
              <h2 className="text-xl font-extrabold">Quiénes le llenaron el plato</h2>
              <ul className="mt-3 grid gap-3">
                {feedings.slice(0, 5).map((f) => (
                  <li key={f.id} className="pl-in flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-feed/30 text-lg" aria-hidden="true">
                      {f.status === 'failed' ? '⚠️' : '🥣'}
                    </span>
                    <FeedingText feeding={f} petName={pet.name} now={now} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </article>
  )
}
