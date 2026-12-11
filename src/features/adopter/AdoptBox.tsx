import { useState } from 'react'
import { signInAnonymously, useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import type { AdoptionRequest, PetWithShelter, Profile } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { HOUSING, applyError, statusInfo, unavailableText, validateApplication, type ApplicationErrors } from './adoption'
import Field from './Field'
import { focusFirstError } from './focusFirstError'
import Consent from '../legal/Consent'
import { consentError } from '../legal/legal'
import ShelterContact from './ShelterContact'

export default function AdoptBox({ pet }: { pet: PetWithShelter }) {
  const { loading, profiles, reload } = useSession()
  const profile = profiles.adopter
  // A visitor's first send opens a session, which reloads it: keep the form on screen meanwhile.
  const [sending, setSending] = useState(false)
  return (
    <section className="card p-5" aria-label={`Adoptar a ${pet.name}`}>
      {loading && !sending ? <Waiting /> : profile
        ? <AdopterBox key={`${pet.id}:${profile.id}`} pet={pet} profile={profile} />
        : <VisitorBox pet={pet} onSent={reload} onBusy={setSending} />}
    </section>
  )
}

const Waiting = () => <p className="animate-pulse text-muted" role="status">Cargando…</p>

const closed = (status: AdoptionRequest['status']) => status === 'rejected' || status === 'withdrawn'

function InProcessNote({ pet }: { pet: PetWithShelter }) {
  if (pet.status !== 'in_process') return null
  return <p className="mt-3 rounded-xl bg-feed/20 px-3 py-2 text-sm">El refugio ya está hablando con alguien por {pet.name}, pero podés mandar tu solicitud igual.</p>
}

/** No account needed: the first application quietly opens an anonymous session, and then the box shows its status. */
function VisitorBox({ pet, onSent, onBusy }: { pet: PetWithShelter; onSent: () => Promise<void>; onBusy: (busy: boolean) => void }) {
  const unavailable = unavailableText(pet.status, pet.name)
  if (unavailable) return <p className="font-semibold">{unavailable}</p>
  return <ApplyForm pet={pet} onSent={onSent} onBusy={onBusy} />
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
        <span className={`chip mt-2 font-semibold ${info.badge}`}>Adopción: {info.label.toLowerCase()}</span>
        <h2 className="mt-2 text-xl font-extrabold">{info.title}</h2>
        <p className="mt-1 text-muted">{info.text}</p>
        {request.status === 'accepted' && <ShelterContact shelter={pet.shelters} />}
        <a className="btn btn-ghost mt-4 w-full" href={closed(request.status) ? '#/' : '#/me'}>
          {closed(request.status) ? 'Conocer otros animales' : 'Ver mis solicitudes'}
        </a>
      </div>
    )
  }

  const unavailable = unavailableText(pet.status, pet.name)
  if (unavailable) return <p className="font-semibold">{unavailable}</p>
  return <ApplyForm pet={pet} profile={profile} onSent={reload} />
}

function ApplyForm({ pet, profile, onSent, onBusy }: {
  pet: PetWithShelter; profile?: Profile; onSent: () => Promise<void>; onBusy?: (busy: boolean) => void
}) {
  const { signedIn } = useSession()
  const [busy, setLocalBusy] = useState(false)
  const setBusy = (value: boolean) => { setLocalBusy(value); onBusy?.(value) }
  const [errors, setErrors] = useState<ApplicationErrors>({})
  const [error, setError] = useState('')
  const [consent, setConsent] = useState(false)
  const [consentProblem, setConsentProblem] = useState('')

  async function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name) ?? '')
    const { values, errors: found } = validateApplication({
      applicant_name: text('applicant_name'), phone: text('phone'), housing: text('housing'), message: text('message'),
    })
    setErrors(found)
    setError('')
    setConsentProblem(consentError(consent, 'application'))
    if (Object.keys(found).length) { focusFirstError(form, found); return }
    if (!consent) { form.querySelector<HTMLInputElement>('input[type=checkbox]')?.focus(); return }
    setBusy(true)
    if (!signedIn) {
      const { error } = await signInAnonymously()
      if (error) { setError('No pudimos enviar tu solicitud. Probá de nuevo.'); setBusy(false); return }
    }
    const { error: failed } = await supabase.rpc('apply_for_pet', {
      p_pet_id: pet.id, p_applicant_name: values.applicant_name, p_phone: values.phone, p_housing: values.housing, p_message: values.message,
    })
    const problem = failed && applyError(failed)
    if (problem && !problem.alreadyApplied) setError(problem.message)
    else await onSent() // shows the status in place of this form
    setBusy(false)
  }

  return (
    <>
      <h2 className="text-xl font-extrabold">¿Le das un hogar a {pet.name}?</h2>
      <p className="mt-1 text-muted">Le mandamos tu solicitud a {pet.shelters.name}. Si te elige, te llama para conocerse.</p>
      <InProcessNote pet={pet} />
      <form noValidate className="mt-4 grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget) }}>
        <Field label="Tu nombre" name="applicant_name" error={errors.applicant_name}>
          <input defaultValue={profile?.name} autoComplete="name" maxLength={80} required />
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
        <Consent what="application" checked={consent} error={consentProblem}
          onChange={(checked) => { setConsent(checked); if (checked) setConsentProblem('') }} />
        {error && <p role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Enviando…' : 'Enviar solicitud'}</button>
        {!profile && <p className="text-center text-sm text-muted">No hace falta crear una cuenta.</p>}
      </form>
    </>
  )
}
