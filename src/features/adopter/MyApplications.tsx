import { useEffect } from 'react'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import type { AdoptionRequest, Pet, Profile, Shelter } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { sortApplications, statusInfo } from './adoption'
import { saveAfterLogin } from './afterLogin'
import ShelterContact from './ShelterContact'

type Row = AdoptionRequest & {
  pets: Pick<Pet, 'id' | 'name' | 'photo_url' | 'status'> & { shelters: Pick<Shelter, 'name' | 'phone'> }
}

export default function MyApplications() {
  const { loading, profile } = useSession()
  const signedOut = !loading && !profile

  useEffect(() => {
    if (!signedOut) return
    saveAfterLogin('#/me')
    window.location.replace('#/login/adopter')
  }, [signedOut])

  if (!profile) return <Waiting />
  if (profile.role === 'shelter') {
    return (
      <section className="card mx-auto mt-4 max-w-md p-6 text-center">
        <p className="text-5xl" aria-hidden="true">🐶</p>
        <h1 className="mt-3 text-2xl font-extrabold">Tu cuenta es de un refugio</h1>
        <p className="mt-2 text-muted">Las solicitudes que recibiste están en tu panel.</p>
        <a className="btn mt-5 w-full" href="#/shelter">Ir a mi refugio</a>
      </section>
    )
  }
  return <List key={profile.id} profile={profile} />
}

const Waiting = () => <p className="animate-pulse py-16 text-center text-muted" role="status">Cargando…</p>

function List({ profile }: { profile: Profile }) {
  const { data, error, reload } = useLive(`applications:${profile.id}`, ['adoption_requests', 'pets'], async () => {
    const { data, error } = await supabase.from('adoption_requests')
      .select('*, pets(id, name, photo_url, status, shelters(name, phone))').eq('applicant_id', profile.id)
    if (error) throw error
    return sortApplications(data as Row[])
  })

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mt-4 text-3xl font-extrabold">Mis solicitudes</h1>
      {!data && !error && <Waiting />}
      {!data && error && (
        <div className="card mt-4 p-6 text-center" role="alert">
          <p className="font-semibold">No pudimos cargar tus solicitudes.</p>
          <button className="btn btn-ghost mt-4" onClick={() => void reload()}>Probar de nuevo</button>
        </div>
      )}
      {data?.length === 0 && (
        <div className="card mt-4 p-8 text-center">
          <p className="text-5xl" aria-hidden="true">🐾</p>
          <p className="mt-3 text-xl font-extrabold">Todavía no pediste ninguna adopción</p>
          <p className="mt-1 text-muted">Hay animales de Rosario esperando conocerte.</p>
          <a className="btn mt-5" href="#/">Conocer animales</a>
        </div>
      )}
      {!!data?.length && (
        <ul className="mt-4 grid gap-4" aria-live="polite">
          {data.map((row) => <li key={row.id}><Item row={row} /></li>)}
        </ul>
      )}
    </div>
  )
}

function Item({ row: { status, pets: pet } }: { row: Row }) {
  const info = statusInfo(status, pet.name)
  const accepted = status === 'accepted'
  return (
    <article className={`card p-4 ${accepted ? 'border-2 border-leaf bg-leaf/10' : ''}`}>
      <div className="flex gap-4">
        <a href={`#/pet/${pet.id}`} className="size-24 shrink-0 overflow-hidden rounded-xl bg-paper" aria-label={`Ver a ${pet.name}`}>
          {pet.photo_url
            ? <img src={pet.photo_url} alt="" className="size-full object-cover" />
            : <span className="grid size-full place-items-center text-4xl" aria-hidden="true">🐾</span>}
        </a>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-extrabold break-words">
            <a href={`#/pet/${pet.id}`}>{pet.name}</a>
          </h2>
          <p className="break-words text-muted">{pet.shelters.name}</p>
          <span className={`chip mt-2 font-semibold ${info.badge}`}>{info.label}</span>
        </div>
      </div>
      <div className="mt-3">
        <p className="text-lg font-bold">
          <span aria-hidden="true" className={accepted ? 'inline-block motion-safe:animate-bounce' : ''}>{info.emoji}</span> {info.title}
        </p>
        <p className="text-muted">{info.text}</p>
        {accepted && <ShelterContact shelter={pet.shelters} />}
      </div>
    </article>
  )
}
