import { useEffect, useState } from 'react'
import { STREAMS_OPEN } from '../../lib/flags'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import type { Donation, Pet, Profile, Shelter, ShelterDetails } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import Activity, { type PetFeeding } from './Activity'
import { mpResultFrom, type MyPayments } from './payments'
import Inbox, { type InboxRequest } from './Inbox'
import Pets from './Pets'
import ShelterForm from './ShelterForm'
import { shelterDraft } from './forms'
import { twitchResultFrom } from '../public/stream'
import Review from './Review'
import Twitch from './Twitch'
import { pendingCount } from './requests'
import { friendlyError } from './text'
import { ErrorNote } from './ui'
import MyData from '../legal/MyData'

const Loading = () => <p role="status" className="py-16 text-center text-muted">Cargando tu refugio…</p>

function LoadFailed({ message, reload }: { message: string; reload: () => Promise<void> }) {
  return (
    <div className="mx-auto max-w-xl space-y-3 py-8">
      <ErrorNote>{friendlyError({ message })}</ErrorNote>
      <button type="button" className="btn" onClick={() => void reload()}>Reintentar</button>
    </div>
  )
}

export default function ShelterDashboard() {
  const { loading, profiles } = useSession()
  const profile = profiles.shelter
  const signedOut = !loading && !profile
  useEffect(() => {
    // Replace, so that "back" does not return here only to be sent away again.
    if (signedOut) window.location.replace('#/login/shelter')
  }, [signedOut])

  if (!profile) return <Loading />
  return <MyShelter key={profile.id} profile={profile} />
}

/** Every column but owner_id, which nobody can read. */
const SHELTER_COLUMNS = 'id, name, barrio, description, phone, created_at, status, review_note, has_feeder, accepts_donations, twitch_login, live_since'

export type MyShelterRow = Shelter & { shelter_details: Omit<ShelterDetails, 'shelter_id'> | null }

function MyShelter({ profile }: { profile: Profile }) {
  // Live on shelters too, so an approval shows up without reloading.
  const { data, error, reload } = useLive(`my-shelter:${profile.id}`, ['pets', 'shelters'], async () => {
    const mine = await supabase.rpc('my_shelter_id')
    if (mine.error) throw mine.error
    if (!mine.data) return { shelter: null }
    const { data, error } = await supabase.from('shelters')
      .select(`${SHELTER_COLUMNS}, shelter_details(contact_name, address, links, cuit)`).eq('id', mine.data as string).maybeSingle()
    if (error) throw error
    return { shelter: data as MyShelterRow | null } // wrapped: to useLive, a bare null means "still loading"
  })
  if (!data) return error ? <LoadFailed message={error} reload={reload} /> : <Loading />
  if (!data.shelter) return <ShelterForm defaultName={profile.name} onSaved={reload} />
  if (data.shelter.status !== 'approved') return <Review shelter={data.shelter} reload={reload} />
  return <Dashboard key={data.shelter.id} shelter={data.shelter} reloadShelter={reload} />
}

async function loadAll(shelterId: string) {
  const [pets, requests, donations, feedings, fund] = await Promise.all([
    supabase.from('pets').select('*').eq('shelter_id', shelterId).order('created_at', { ascending: false }),
    supabase.from('adoption_requests').select('*, pets!inner(id, name, photo_url, status)').eq('pets.shelter_id', shelterId).order('created_at', { ascending: false }),
    supabase.from('donations').select('*').eq('shelter_id', shelterId).order('created_at', { ascending: false }).limit(15),
    supabase.from('feedings').select('*, pets!inner(name, shelter_id)').eq('pets.shelter_id', shelterId).order('created_at', { ascending: false }).limit(15),
    supabase.rpc('my_payments'),
  ])
  for (const { error } of [pets, requests, donations, feedings, fund]) if (error) throw error
  return {
    pets: pets.data as Pet[], requests: requests.data as InboxRequest[],
    donations: donations.data as Donation[], feedings: feedings.data as PetFeeding[],
    payments: fund.data as MyPayments,
  }
}

type Tab = 'pets' | 'requests' | 'activity'

function Dashboard({ shelter, reloadShelter }: { shelter: MyShelterRow; reloadShelter: () => Promise<void> }) {
  const { data, error, reload } = useLive(`dashboard:${shelter.id}`, ['pets', 'adoption_requests', 'donations', 'feedings'], () => loadAll(shelter.id))
  // Back from connecting Mercado Pago or Twitch: show how it went, in Actividad.
  const [tab, setTab] = useState<Tab>(() => mpResultFrom(window.location.hash) || twitchResultFrom(window.location.hash) ? 'activity' : 'pets')
  const [editing, setEditing] = useState(false)

  if (editing) return (
    <ShelterForm draft={shelterDraft(shelter, shelter.shelter_details)} onCancel={() => setEditing(false)}
      onSaved={async () => { await reloadShelter(); setEditing(false) }} />
  )

  const pending = pendingCount(data?.requests ?? [])
  const tabs: [Tab, string][] = [['pets', 'Mascotas'], ['requests', 'Solicitudes'], ['activity', 'Actividad']]

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold wrap-anywhere sm:text-3xl">{shelter.name}</h1>
          <p className="text-muted wrap-anywhere">{[shelter.barrio, shelter.phone].filter(Boolean).join(' · ') || 'Sumá tu barrio y un teléfono'}</p>
        </div>
        <button type="button" className="btn btn-ghost shrink-0 px-4 text-sm" onClick={() => setEditing(true)}>Editar refugio</button>
      </div>

      <nav aria-label="Secciones del refugio" className="card sticky top-2 z-10 grid grid-cols-[1fr_auto_1fr] gap-1 p-1 text-sm font-semibold">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" aria-current={tab === id ? 'true' : undefined} onClick={() => setTab(id)}
            className={`flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-xl px-3 ${tab === id ? 'bg-ink text-white' : 'hover:bg-paper'}`}>
            {label}
            {id === 'requests' && pending > 0 && (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-feed px-1 text-xs font-bold text-ink">
                {pending}<span className="sr-only"> pendientes</span>
              </span>
            )}
          </button>
        ))}
      </nav>
      <p role="status" className="sr-only">{pending > 0 ? `Solicitudes pendientes: ${pending}` : ''}</p>

      {error && data && <ErrorNote>No pudimos actualizar. Lo que ves puede estar atrasado.</ErrorNote>}
      {!data ? (error ? <LoadFailed message={error} reload={reload} /> : <Loading />) : (
        <>
          {/* Hidden, not removed: a half-typed pet survives a look at another tab. */}
          <div hidden={tab !== 'pets'}><Pets shelterId={shelter.id} pets={data.pets} reload={reload} /></div>
          {tab === 'requests' && <Inbox requests={data.requests} reload={reload} />}
          {tab === 'activity' && (
            <div className="space-y-4">
              <Activity donations={data.donations} feedings={data.feedings} payments={data.payments} hasFeeder={shelter.has_feeder} reload={reload} />
              {STREAMS_OPEN && <Twitch login={shelter.twitch_login} live={shelter.live_since !== null} reload={reloadShelter} />}
            </div>
          )}
        </>
      )}
      <MyData canDelete={false} />
    </div>
  )
}
