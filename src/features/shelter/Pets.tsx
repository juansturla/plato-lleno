import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Pet, PetStatus } from '../../lib/types'
import PetForm from './PetForm'
import { PET_STATUS, SPECIES } from './text'
import { Confirm } from './ui'

const statusColor: Record<PetStatus, string> = {
  available: 'border-leaf/30 bg-leaf/10 text-leaf', in_treatment: 'border-feed bg-feed/20', adopted: 'bg-paper text-muted',
}

export default function Pets({ shelterId, pets, reload }: { shelterId: string; pets: Pet[]; reload: () => Promise<void> }) {
  const [form, setForm] = useState<{ pet?: Pet } | null>(null)
  const [deleting, setDeleting] = useState<Pet | null>(null)
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null)

  function open(pet?: Pet) {
    setSaved(null)
    setForm({ pet })
    window.scrollTo({ top: 0 })
  }

  async function remove(pet: Pet) {
    const { error } = await supabase.from('pets').delete().eq('id', pet.id).select('id').single()
    if (error) throw error
    setSaved(null)
    void reload()
  }

  if (form) return (
    <PetForm shelterId={shelterId} pet={form.pet} onCancel={() => setForm(null)}
      onSaved={(pet) => { setForm(null); setSaved(pet); window.scrollTo({ top: 0 }); void reload() }} />
  )

  return (
    <section aria-label="Mascotas" className="space-y-4">
      <div role="status" className="empty:hidden">
        {saved && (
          <p className="rounded-xl border border-leaf/30 bg-leaf/10 px-4 py-3">
            ¡Listo! Guardamos a <strong>{saved.name}</strong>. <a className="font-semibold text-leaf underline" href={`#/pet/${saved.id}`}>Ver su ficha</a>
          </p>
        )}
      </div>
      <button type="button" className="btn w-full sm:w-auto" onClick={() => open()}>+ Sumar una mascota</button>

      {pets.length === 0 ? (
        <p className="card p-8 text-center text-muted">Todavía no cargaste mascotas. Sacale una foto a la primera y publicala: son unos segundos.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {pets.map((pet) => (
            <li key={pet.id} className="card overflow-hidden">
              <div className="flex gap-3 p-3">
                {pet.photo_url
                  ? <img src={pet.photo_url} alt={`Foto de ${pet.name}`} loading="lazy" className="size-20 shrink-0 rounded-xl bg-paper object-cover" />
                  : <div aria-hidden className="grid size-20 shrink-0 place-items-center rounded-xl bg-paper text-3xl">🐾</div>}
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-bold">{pet.name}</h2>
                  <p className="truncate text-sm text-muted">{[SPECIES[pet.species], pet.age].filter(Boolean).join(' · ')}</p>
                  <span className={`chip mt-1 ${statusColor[pet.status]}`}>{PET_STATUS[pet.status]}</span>
                </div>
              </div>
              <div className="grid grid-cols-3 divide-x divide-line border-t border-line text-sm font-semibold">
                <a className="grid min-h-11 place-items-center hover:bg-paper" href={`#/pet/${pet.id}`}>Ver ficha</a>
                <button type="button" aria-label={`Editar a ${pet.name}`} className="min-h-11 cursor-pointer hover:bg-paper" onClick={() => open(pet)}>Editar</button>
                <button type="button" aria-label={`Borrar a ${pet.name}`} className="min-h-11 cursor-pointer text-alert hover:bg-paper" onClick={() => setDeleting(pet)}>Borrar</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {deleting && (
        <Confirm title={`¿Borrar a ${deleting.name}?`} action="Sí, borrar" danger onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)}>
          <p>También se borran sus solicitudes y sus donaciones, incluso las que sumaron al fondo. No se puede deshacer.</p>
        </Confirm>
      )}
    </section>
  )
}
