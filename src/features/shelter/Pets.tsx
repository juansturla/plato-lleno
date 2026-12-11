import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Pet, PetStatus } from '../../lib/types'
import PetForm from './PetForm'
import { splitArchived } from './requests'
import { PET_STATUS, SPECIES } from './text'
import { Confirm } from './ui'

const statusColor: Record<PetStatus, string> = {
  available: 'border-leaf/30 bg-leaf/10 text-leaf', in_process: 'border-feed bg-feed', in_treatment: 'border-feed bg-feed/20', adopted: 'bg-paper text-muted',
}

export default function Pets({ shelterId, pets, reload }: { shelterId: string; pets: Pet[]; reload: () => Promise<void> }) {
  const [form, setForm] = useState<{ pet?: Pet } | null>(null)
  const [archiving, setArchiving] = useState<Pet | null>(null)
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null)

  function open(pet?: Pet) {
    setSaved(null)
    setForm({ pet })
    window.scrollTo({ top: 0 })
  }

  /** Archived pets leave the public site; their applications and donations stay. */
  async function setArchived(pet: Pet, archived: boolean) {
    const { error } = await supabase.from('pets').update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('id', pet.id).select('id').single()
    if (error) throw error
    setSaved(null)
    void reload()
  }

  const { listed, archived } = splitArchived(pets)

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

      {listed.length === 0 ? (
        <p className="card p-8 text-center text-muted">Todavía no cargaste mascotas. Sacale una foto a la primera y publicala: son unos segundos.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {listed.map((pet) => (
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
                <button type="button" aria-label={`Archivar a ${pet.name}`} className="min-h-11 cursor-pointer text-alert hover:bg-paper" onClick={() => setArchiving(pet)}>Archivar</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <details className="card p-4">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Archivadas ({archived.length})</summary>
          <ul className="mt-2 divide-y divide-line">
            {archived.map((pet) => (
              <li key={pet.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{pet.name}</span>
                <button type="button" className="btn btn-ghost shrink-0 px-4 text-sm" aria-label={`Volver a publicar a ${pet.name}`}
                  onClick={() => void setArchived(pet, false)}>
                  Volver a publicar
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {archiving && (
        <Confirm title={`¿Archivar a ${archiving.name}?`} action="Sí, archivar" onConfirm={() => setArchived(archiving, true)} onClose={() => setArchiving(null)}>
          <p>Deja de verse en el sitio y no recibe solicitudes nuevas. Sus solicitudes y donaciones quedan guardadas, y podés volver a publicarla cuando quieras.</p>
        </Confirm>
      )}
    </section>
  )
}
