import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { Shelter } from '../../lib/types'
import { shelterErrors, shelterValues, type Errors, type ShelterDraft } from './forms'
import { friendlyError } from './text'
import { ErrorNote, Field } from './ui'

export default function ShelterForm({ shelter, defaultName = '', onSaved, onCancel }: {
  shelter?: Shelter; defaultName?: string; onSaved: () => Promise<void> | void; onCancel?: () => void
}) {
  const [draft, setDraft] = useState<ShelterDraft>(shelter ?? { name: defaultName, barrio: '', description: '', phone: '' })
  const [errors, setErrors] = useState<Errors<ShelterDraft>>({})
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<ShelterDraft>) => setDraft((d) => ({ ...d, ...patch }))

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const found = shelterErrors(draft)
    setErrors(found)
    setFailed('')
    if (Object.keys(found).length) return
    setBusy(true)
    const values = shelterValues(draft)
    const { error } = shelter
      ? await supabase.from('shelters').update(values).eq('id', shelter.id).select('id').single()
      : await supabase.from('shelters').insert(values)
    // 23505: it already exists (created in another tab), so just show it.
    if (error && error.code !== '23505') setFailed(friendlyError(error))
    else await onSaved()
    setBusy(false)
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="card mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-extrabold">{shelter ? 'Editar el refugio' : 'Contanos de tu refugio'}</h1>
        <p className="mt-1 text-muted">{shelter ? 'Los cambios se ven en el momento.' : 'Es lo último antes de cargar tu primera mascota.'}</p>
      </div>
      <Field id="shelter-name" label="Nombre del refugio" error={errors.name}>
        {(p) => <input {...p} className="field" required maxLength={80} value={draft.name} onChange={(e) => set({ name: e.target.value })} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="shelter-barrio" label="Barrio" error={errors.barrio}>
          {(p) => <input {...p} className="field" maxLength={80} placeholder="Ej.: Fisherton" value={draft.barrio} onChange={(e) => set({ barrio: e.target.value })} />}
        </Field>
        <Field id="shelter-phone" label="Teléfono" error={errors.phone}>
          {(p) => <input {...p} className="field" type="tel" autoComplete="tel" maxLength={40} placeholder="Ej.: 341 555 1234" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />}
        </Field>
      </div>
      <Field id="shelter-description" label="Descripción" error={errors.description}>
        {(p) => <textarea {...p} className="field" rows={4} maxLength={1000} placeholder="Qué hacen, a quiénes cuidan…" value={draft.description} onChange={(e) => set({ description: e.target.value })} />}
      </Field>
      {failed && <ErrorNote>{failed}</ErrorNote>}
      <div className="flex flex-wrap gap-2">
        <button className="btn flex-1 sm:flex-none" disabled={busy}>{busy ? 'Guardando…' : shelter ? 'Guardar cambios' : 'Crear refugio'}</button>
        {onCancel && <button type="button" className="btn btn-ghost" disabled={busy} onClick={onCancel}>Cancelar</button>}
      </div>
    </form>
  )
}
