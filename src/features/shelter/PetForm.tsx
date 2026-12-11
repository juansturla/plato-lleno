import { newId } from '../../lib/id'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { Pet, Species } from '../../lib/types'
import { emptyPet, petErrors, petValues, type Errors, type PetDraft } from './forms'
import { preparePhoto, storedPhotoPath } from './photo'
import { PET_STATUS, SEX, SIZE, SPECIES, friendlyError } from './text'
import { ErrorNote, Field } from './ui'

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)

/** Uploads under a new name every time, so no cached copy of an older photo shows up. */
async function upload(shelterId: string, blob: Blob) {
  const bucket = supabase.storage.from('pet-photos')
  const path = `${shelterId}/${newId()}.jpg`
  const { error } = await bucket.upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return bucket.getPublicUrl(path).data.publicUrl
}

export default function PetForm({ shelterId, pet, onSaved, onCancel }: {
  shelterId: string; pet?: Pet; onSaved: (saved: { id: string; name: string }) => void; onCancel: () => void
}) {
  const [draft, setDraft] = useState<PetDraft>(pet ?? emptyPet)
  const [photoUrl, setPhotoUrl] = useState(pet?.photo_url ?? null)
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null)
  const [reading, setReading] = useState(false)
  const [errors, setErrors] = useState<Errors<PetDraft>>({})
  const [failed, setFailed] = useState('')
  const [uploadFailed, setUploadFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const pick = useRef(0)
  const set = (patch: Partial<PetDraft>) => setDraft((d) => ({ ...d, ...patch }))

  useEffect(() => {
    if (photo) return () => URL.revokeObjectURL(photo.preview)
  }, [photo])
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid] input, input[aria-invalid], textarea[aria-invalid], select[aria-invalid]')?.focus()
  }, [errors])

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same photo can be picked again
    if (!file) return
    const mine = ++pick.current
    setReading(true)
    setFailed('')
    setUploadFailed(false)
    try {
      const blob = await preparePhoto(file)
      if (mine === pick.current) setPhoto({ blob, preview: URL.createObjectURL(blob) })
    } catch {
      if (mine === pick.current) setFailed('No pudimos abrir esa foto. Probá con otra.')
    }
    if (mine === pick.current) setReading(false)
  }

  async function save(withPhoto: boolean) {
    const found = petErrors(draft)
    setErrors(found)
    setFailed('')
    setUploadFailed(false)
    if (Object.keys(found).length) return
    setBusy(true)
    let photo_url = photoUrl
    if (withPhoto && photo) {
      try {
        photo_url = await upload(shelterId, photo.blob)
        setPhotoUrl(photo_url)
        setPhoto(null)
      } catch {
        setUploadFailed(true)
        setBusy(false)
        return
      }
    }
    const values = {
      ...petValues(draft), photo_url,
      // Left alone: don't undo an adoption accepted while this form was open.
      ...(pet && draft.status === pet.status && { status: undefined }),
    }
    const { data, error } = pet
      ? await supabase.from('pets').update(values).eq('id', pet.id).select('id, name').single()
      : await supabase.from('pets').insert({ ...values, shelter_id: shelterId }).select('id, name').single()
    setBusy(false)
    if (error) { setFailed(friendlyError(error)); return }
    // A replaced photo is not needed anymore. If removing it fails, it only takes space.
    const old = pet && pet.photo_url !== photo_url && storedPhotoPath(pet.photo_url, shelterId)
    if (old) void supabase.storage.from('pet-photos').remove([old])
    onSaved(data)
  }

  const shown = photo?.preview ?? photoUrl
  const photoInput = 'sr-only'
  const photoButton = 'btn btn-ghost flex-1 px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-leaf'

  return (
    <form ref={formRef} noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void save(true) }} className="card mx-auto max-w-xl space-y-5 p-4 sm:p-6">
      <h2 className="text-xl font-extrabold">{pet ? `Editar a ${pet.name}` : 'Sumar una mascota'}</h2>

      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <div role="group" aria-label="Foto">
          {shown
            ? <img src={shown} alt="Foto elegida" className="aspect-4/3 w-full rounded-xl bg-paper object-cover" />
            : <div aria-hidden className="grid aspect-5/2 w-full place-items-center rounded-xl border-2 border-dashed border-line bg-paper text-4xl">📷</div>}
          <div className="mt-2 flex gap-2">
            <label className={photoButton}>
              Sacar foto
              <input type="file" accept="image/*" capture="environment" className={photoInput} onChange={(e) => void pickPhoto(e)} />
            </label>
            <label className={photoButton}>
              Elegir foto
              <input type="file" accept="image/*" className={photoInput} onChange={(e) => void pickPhoto(e)} />
            </label>
          </div>
          <p role="status" className="mt-1 text-sm text-muted empty:hidden">{reading ? 'Preparando la foto…' : ''}</p>
        </div>

        <Field id="pet-name" label="Nombre" error={errors.name}>
          {(p) => <input {...p} className="field" required maxLength={40} autoComplete="off" autoCapitalize="words" value={draft.name} onChange={(e) => set({ name: e.target.value })} />}
        </Field>

        <div role="radiogroup" aria-labelledby="species-label" aria-required aria-invalid={errors.species ? true : undefined} aria-describedby={errors.species ? 'species-error' : undefined}>
          <p id="species-label" className="label">¿Qué animal es?</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(SPECIES) as Species[]).map((s) => (
              <label key={s} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line font-semibold has-checked:border-leaf has-checked:bg-leaf has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf">
                <input type="radio" name="species" className="sr-only" checked={draft.species === s} onChange={() => set({ species: s })} />
                {SPECIES[s]}
              </label>
            ))}
          </div>
          {errors.species && <p id="species-error" className="mt-1 text-sm text-alert">{errors.species}</p>}
        </div>

        <details open={!!pet} className="rounded-xl border border-line">
          <summary className="cursor-pointer px-3 py-3 font-semibold">Más datos (opcional)</summary>
          <div className="space-y-4 p-3 pt-1">
            <div className="grid grid-cols-2 gap-3">
              <Field id="pet-sex" label="Sexo">
                {(p) => <select {...p} className="field" value={draft.sex} onChange={(e) => set({ sex: e.target.value as Pet['sex'] })}>{options(SEX)}</select>}
              </Field>
              <Field id="pet-age" label="Edad" error={errors.age}>
                {(p) => <input {...p} className="field" maxLength={40} placeholder="Ej.: 2 años" value={draft.age} onChange={(e) => set({ age: e.target.value })} />}
              </Field>
              <Field id="pet-size" label="Tamaño">
                {(p) => <select {...p} className="field" value={draft.size} onChange={(e) => set({ size: e.target.value as Pet['size'] })}>{options(SIZE)}</select>}
              </Field>
              <Field id="pet-status" label="Estado">
                {(p) => <select {...p} className="field" value={draft.status} onChange={(e) => set({ status: e.target.value as Pet['status'] })}>{options(PET_STATUS)}</select>}
              </Field>
            </div>
            <Field id="pet-portions" label="Porciones por día" error={errors.daily_portions}>
              {(p) => (
                <select {...p} className="field" value={draft.daily_portions} onChange={(e) => set({ daily_portions: Number(e.target.value) })}>
                  {Array.from({ length: 21 }, (_, n) => <option key={n} value={n}>{n}</option>)}
                </select>
              )}
            </Field>
            <p className="-mt-2 text-sm text-muted">Al llegar a ese número, las donaciones van al fondo del refugio.</p>
            <Field id="pet-story" label="Su historia" error={errors.story}>
              {(p) => <textarea {...p} className="field" rows={4} maxLength={2000} placeholder="Cómo llegó, cómo es, qué le gusta…" value={draft.story} onChange={(e) => set({ story: e.target.value })} />}
            </Field>
          </div>
        </details>
      </fieldset>

      {failed && <ErrorNote>{failed}</ErrorNote>}
      {uploadFailed && (
        <div className="space-y-2">
          <ErrorNote>No pudimos subir la foto. No perdiste nada: probá guardar de nuevo, o seguí sin la foto nueva.</ErrorNote>
          <button type="button" className="btn btn-ghost w-full" disabled={busy} onClick={() => void save(false)}>Guardar sin la foto nueva</button>
        </div>
      )}
      <div className="flex gap-2">
        <button className="btn flex-1" disabled={busy || reading}>{busy ? 'Guardando…' : pet ? 'Guardar cambios' : 'Publicar'}</button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  )
}
