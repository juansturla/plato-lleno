import { useState } from 'react'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import type { AdoptionRequest, Pet, Profile, Shelter } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { sortApplications, statusInfo } from './adoption'
import SaveApplications from './SaveApplications'
import MyData from '../legal/MyData'
import ShelterContact from './ShelterContact'

type Row = AdoptionRequest & {
  pets: Pick<Pet, 'id' | 'name' | 'photo_url' | 'status'> & { shelters: Pick<Shelter, 'name' | 'phone'> }
}

export default function MyApplications() {
  const { loading, profiles } = useSession()
  const profile = profiles.adopter
  if (loading) return <Waiting />
  if (!profile) return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mt-4 text-3xl font-extrabold">Mis solicitudes</h1>
      <Empty />
      <p className="mt-4 text-center text-muted">
        ¿Guardaste tus solicitudes con tu correo? <a className="font-semibold text-leaf underline" href="#/login/adopter">Entrá para verlas</a>
      </p>
    </div>
  )
  return <List key={profile.id} profile={profile} />
}

function Empty() {
  return (
    <div className="card mt-4 p-8 text-center">
      <p className="text-5xl" aria-hidden="true">🐾</p>
      <p className="mt-3 text-xl font-extrabold">Todavía no pediste ninguna adopción</p>
      <p className="mt-1 text-muted">Hay animales de Rosario esperando conocerte.</p>
      <a className="btn mt-5" href="#/">Conocer animales</a>
    </div>
  )
}

const Waiting = () => <p className="animate-pulse py-16 text-center text-muted" role="status">Cargando…</p>

function List({ profile }: { profile: Profile }) {
  const { anonymous, email, profiles } = useSession()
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
      {data?.length === 0 && <Empty />}
      {!!data?.length && anonymous && <SaveApplications />}
      {!anonymous && email && <p className="mt-1 text-sm text-muted">Guardadas con {email}.</p>}
      {!!data?.length && (
        <ul className="mt-4 grid gap-4" aria-live="polite">
          {data.map((row) => <li key={row.id}><Item row={row} reload={reload} /></li>)}
        </ul>
      )}
      {data && <MyData canDelete={!profiles.shelter} />}
    </div>
  )
}

function Item({ row: { id, status, pets: pet }, reload }: { row: Row; reload: () => Promise<void> }) {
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
        {status === 'pending' && <Withdraw id={id} petName={pet.name} reload={reload} />}
      </div>
    </article>
  )
}

/** Two steps, so a stray tap doesn't cancel an application. */
function Withdraw({ id, petName, reload }: { id: string; petName: string; reload: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function withdraw() {
    setBusy(true)
    setFailed(false)
    const { error } = await supabase.rpc('withdraw_application', { p_request_id: id })
    if (error) setFailed(true)
    await reload()
    setBusy(false)
    setAsking(false)
  }

  if (!asking) return (
    <button type="button" className="mt-3 min-h-11 cursor-pointer text-sm font-semibold text-muted underline" onClick={() => setAsking(true)}>
      Cancelar solicitud
    </button>
  )
  return (
    <div className="mt-3 rounded-xl bg-paper p-3" role="group" aria-label={`Cancelar la solicitud por ${petName}`}>
      <p className="font-semibold">¿Cancelás tu solicitud por {petName}?</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn flex-1 px-3" disabled={busy} onClick={() => void withdraw()}>{busy ? 'Cancelando…' : 'Sí, cancelar'}</button>
        <button type="button" className="btn btn-ghost flex-1 px-3" disabled={busy} onClick={() => setAsking(false)}>No</button>
      </div>
      {failed && <p role="alert" className="mt-2 text-sm font-semibold text-alert">No pudimos cancelarla. Puede que el refugio ya haya decidido.</p>}
    </div>
  )
}
