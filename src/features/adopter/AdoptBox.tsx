import { useState } from 'react'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import type { AdoptionRequest, PetWithShelter, Profile } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { go } from '../../lib/useRoute'
import { HOUSING, applyError, statusInfo, unavailableText, validateApplication, type ApplicationErrors } from './adoption'
import { saveAfterLogin } from './afterLogin'
import Field from './Field'
import { focusFirstError } from './focusFirstError'
import ShelterContact from './ShelterContact'

export default function AdoptBox({ pet }: { pet: PetWithShelter }) {
  const { loading, profile } = useSession()
  return (
    <section className="card p-5" aria-label={`Adoptar a ${pet.name}`}>
      {loading ? <Waiting /> : profile?.role === 'adopter'
        ? <AdopterBox key={`${pet.id}:${profile.id}`} pet={pet} profile={profile} />
        : <VisitorBox pet={pet} isShelter={profile?.role === 'shelter'} />}
    </section>
  )
}

const Waiting = () => <p className="animate-pulse text-muted" role="status">Cargando…</p>

function VisitorBox({ pet, isShelter }: { pet: PetWithShelter; isShelter: boolean }) {
  const unavailable = unavailableText(pet.status, pet.name)
  if (unavailable) return <p className="font-semibold">{unavailable}</p>
  if (isShelter) return <p className="text-muted">Estás con una cuenta de refugio. Para adoptar hace falta una cuenta de adoptante.</p>
  return (
    <>
      <h2 className="text-xl font-extrabold">¿Le das un hogar a {pet.name}?</h2>
      <p className="mt-1 text-muted">Completás una solicitud corta y el refugio te contacta.</p>
      <button className="btn mt-4 w-full" onClick={() => { saveAfterLogin(window.location.hash); go('#/login/adopter') }}>
        Quiero adoptar
      </button>
    </>
  )
}

function AdopterBox({ pet, profile }: { pet: PetWithShelter; profile: Profile }) {
  const { data, error, reload } = useLive(`adopt:${profile.id}:${pet.id}`, ['adoption_requests'], async () => {
    const { data, error } = await supabase.from('adoption_requests')
      .select('id, status').eq('pet_id', pet.id).eq('applicant_id', profile.id).limit(1)
    if (error) throw error
    return data as Pick<AdoptionRequest, 'id' | 'status'>[]
  })

  if (!data) {
    if (!error) return <Waiting />
    return (
      <div role="alert">
        <p className="font-semibold">No pudimos ver si ya enviaste una solicitud.</p>
        <button className="btn btn-ghost mt-3" onClick={() => void reload()}>Probar de nuevo</button>
      </div>
    )
  }

  const request = data[0]
  if (request) {
    const info = statusInfo(request.status, pet.name)
    return (
      <div role="status">
        <p className="text-4xl" aria-hidden="true">{info.emoji}</p>
        <span className={`chip mt-2 font-semibold ${info.badge}`}>Solicitud: {info.label.toLowerCase()}</span>
        <h2 className="mt-2 text-xl font-extrabold">{info.title}</h2>
        <p className="mt-1 text-muted">{info.text}</p>
        {request.status === 'accepted' && <ShelterContact shelter={pet.shelters} />}
        <a className="btn btn-ghost mt-4 w-full" href={request.status === 'rejected' ? '#/' : '#/me'}>
          {request.status === 'rejected' ? 'Conocer otros animales' : 'Ver mis solicitudes'}
        </a>
      </div>
    )
  }

  const unavailable = unavailableText(pet.status, pet.name)
  if (unavailable) return <p className="font-semibold">{unavailable}</p>
  return <ApplyForm pet={pet} profile={profile} onSent={reload} />
}

function ApplyForm({ pet, profile, onSent }: { pet: PetWithShelter; profile: Profile; onSent: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<ApplicationErrors>({})
  const [error, setError] = useState('')

  async function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name) ?? '')
    const { values, errors: found } = validateApplication({
      applicant_name: text('applicant_name'), phone: text('phone'), housing: text('housing'), message: text('message'),
    })
    setErrors(found)
    setError('')
    if (Object.keys(found).length) { focusFirstError(form, found); return }
    setBusy(true)
    const { error: failed } = await supabase.from('adoption_requests').insert({ pet_id: pet.id, ...values })
    const problem = failed && applyError(failed)
    if (problem && !problem.alreadyApplied) setError(problem.message)
    else await onSent() // shows the status in place of this form
    setBusy(false)
  }

  return (
    <>
      <h2 className="text-xl font-extrabold">¿Le das un hogar a {pet.name}?</h2>
      <p className="mt-1 text-muted">Tu solicitud le llega a {pet.shelters.name}.</p>
      <form noValidate className="mt-4 grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget) }}>
        <Field label="Tu nombre" name="applicant_name" error={errors.applicant_name}>
          <input defaultValue={profile.name} autoComplete="name" maxLength={80} required />
        </Field>
        <Field label="Teléfono" name="phone" error={errors.phone} hint="Solo lo ve el refugio.">
          <input type="tel" autoComplete="tel" inputMode="tel" maxLength={40} placeholder="341 555 1234" required />
        </Field>
        <Field label={`¿Dónde viviría ${pet.name}?`} name="housing" error={errors.housing}>
          <select defaultValue="" required>
            <option value="" disabled>Elegí una opción</option>
            {HOUSING.map((h) => <option key={h}>{h}</option>)}
          </select>
        </Field>
        <Field label="Contale algo al refugio (opcional)" name="message" error={errors.message}>
          <textarea rows={3} maxLength={1000} placeholder="Quiénes son en casa, si hay otros animales…" />
        </Field>
        {error && <p role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Enviando…' : 'Enviar mi solicitud'}</button>
      </form>
    </>
  )
}
