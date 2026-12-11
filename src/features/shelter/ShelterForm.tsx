import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { emptyShelter, saveShelterArgs, shelterErrors, type Errors, type ShelterDraft } from './forms'
import Consent from '../legal/Consent'
import { consentError } from '../legal/legal'
import { friendlyError } from './text'
import { ErrorNote, Field } from './ui'

/** Creates the shelter or edits it, with the details an admin checks. `resubmit` sends a rejected shelter back for review. */
export default function ShelterForm({ draft: initial, defaultName = '', resubmit, onSaved, onCancel }: {
  draft?: ShelterDraft; defaultName?: string; resubmit?: boolean; onSaved: () => Promise<void> | void; onCancel?: () => void
}) {
  const editing = !!initial
  const [draft, setDraft] = useState<ShelterDraft>(initial ?? emptyShelter(defaultName))
  const [errors, setErrors] = useState<Errors<ShelterDraft>>({})
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)
  const [consent, setConsent] = useState(editing) // accepted when the shelter was created
  const [consentProblem, setConsentProblem] = useState('')
  const set = (patch: Partial<ShelterDraft>) => setDraft((d) => ({ ...d, ...patch }))

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const found = shelterErrors(draft)
    setErrors(found)
    setFailed('')
    setConsentProblem(consentError(consent, 'shelter'))
    if (Object.keys(found).length || !consent) return
    setBusy(true)
    const saved = await supabase.rpc('save_my_shelter', saveShelterArgs(draft))
    const error = saved.error ?? (resubmit ? (await supabase.rpc('resubmit_shelter')).error : null)
    if (error) setFailed(friendlyError(error))
    else await onSaved()
    setBusy(false)
  }

  const text = (key: keyof ShelterDraft, max: number, extra: Record<string, string> = {}) => (p: object) =>
    <input {...p} {...extra} className="field" maxLength={max} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="card mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-extrabold">{resubmit ? 'Corregí los datos' : editing ? 'Editar el refugio' : 'Contanos de tu refugio'}</h1>
        <p className="mt-1 text-muted">
          {resubmit ? 'Cuando lo vuelvas a enviar, lo revisamos de nuevo.'
            : editing ? 'Los cambios se ven en el momento.'
            : 'Lo revisamos antes de publicarlo, para que en Plato Lleno haya solo refugios reales.'}
        </p>
      </div>
      <Field id="shelter-name" label="Nombre del refugio" error={errors.name}>{text('name', 80, { required: '' })}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="shelter-barrio" label="Barrio" error={errors.barrio}>{text('barrio', 80, { placeholder: 'Ej.: Fisherton' })}</Field>
        <Field id="shelter-phone" label="Teléfono" error={errors.phone}>
          {text('phone', 40, { type: 'tel', autoComplete: 'tel', placeholder: 'Ej.: 341 555 1234', required: '' })}
        </Field>
      </div>
      <Field id="shelter-description" label="Descripción" error={errors.description}>
        {(p) => <textarea {...p} className="field" rows={4} maxLength={1000} placeholder="Qué hacen, a quiénes cuidan…" value={draft.description} onChange={(e) => set({ description: e.target.value })} />}
      </Field>

      <fieldset className="space-y-4 rounded-xl bg-paper p-4">
        <legend className="sr-only">Para revisar el refugio</legend>
        <div>
          <p className="font-bold">Para revisar el refugio</p>
          <p className="text-sm text-muted">Esto no se publica: solo lo ve el equipo de Plato Lleno.</p>
        </div>
        <Field id="shelter-contact" label="Persona a cargo" error={errors.contact_name}>
          {text('contact_name', 80, { autoComplete: 'name', required: '' })}
        </Field>
        <Field id="shelter-address" label="Dirección (opcional)" error={errors.address}>{text('address', 200, { autoComplete: 'street-address' })}</Field>
        <Field id="shelter-links" label="Redes o sitio web (opcional)" error={errors.links}>
          {text('links', 500, { placeholder: 'Ej.: instagram.com/turefugio' })}
        </Field>
        <Field id="shelter-cuit" label="CUIT, si tienen (opcional)" error={errors.cuit}>{text('cuit', 20, { inputMode: 'numeric' })}</Field>
      </fieldset>

      {!editing && <Consent what="shelter" checked={consent} error={consentProblem}
        onChange={(checked) => { setConsent(checked); if (checked) setConsentProblem('') }} />}
      {failed && <ErrorNote>{failed}</ErrorNote>}
      <div className="flex flex-wrap gap-2">
        <button className="btn flex-1 sm:flex-none" disabled={busy}>
          {busy ? 'Guardando…' : resubmit ? 'Volver a enviar' : editing ? 'Guardar cambios' : 'Enviar para revisión'}
        </button>
        {onCancel && <button type="button" className="btn btn-ghost" disabled={busy} onClick={onCancel}>Cancelar</button>}
      </div>
    </form>
  )
}
