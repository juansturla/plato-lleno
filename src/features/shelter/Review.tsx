import { useState } from 'react'
import type { MyShelterRow } from './ShelterDashboard'
import ShelterForm from './ShelterForm'
import { shelterDraft } from './forms'

const COPY = {
  pending: {
    emoji: '🔎', title: 'Estamos revisando tu refugio',
    text: 'Lo miramos antes de publicarlo, para que en Plato Lleno haya solo refugios reales. Puede que te llamemos para conocerte. Apenas esté aprobado, vas a poder cargar tus animales desde acá.',
  },
  rejected: {
    emoji: '✏️', title: 'Hay que corregir algunos datos',
    text: 'No pudimos aprobar tu refugio todavía. Corregí lo que te pedimos y volvé a enviarlo.',
  },
  suspended: {
    emoji: '⏸️', title: 'Tu refugio está pausado',
    text: 'Por ahora tu refugio y sus animales no se ven en el sitio, y no recibe solicitudes.',
  },
}

/** What a shelter sees until an admin approves it, or after a rejection or suspension. */
export default function Review({ shelter, reload }: { shelter: MyShelterRow; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  if (shelter.status === 'approved') return null
  const rejected = shelter.status === 'rejected'

  if (editing) return (
    <ShelterForm draft={shelterDraft(shelter, shelter.shelter_details)} resubmit={rejected} onCancel={() => setEditing(false)}
      onSaved={async () => { await reload(); setEditing(false) }} />
  )

  const copy = COPY[shelter.status]
  return (
    <section className="card mx-auto mt-4 max-w-xl p-6" role="status">
      <p className="text-5xl" aria-hidden="true">{copy.emoji}</p>
      <h1 className="mt-3 text-2xl font-extrabold">{copy.title}</h1>
      <p className="mt-2 text-muted">{copy.text}</p>
      {shelter.review_note && (
        <div className="mt-4 rounded-xl bg-paper p-4">
          <p className="text-sm font-semibold">{rejected ? 'Lo que hay que corregir' : 'El motivo'}</p>
          <p className="mt-1 break-words whitespace-pre-line">{shelter.review_note}</p>
        </div>
      )}
      <dl className="mt-4 grid gap-1 text-sm">
        <div className="flex gap-2"><dt className="font-semibold">Refugio:</dt><dd className="min-w-0 break-words">{shelter.name}</dd></div>
        {shelter.phone && <div className="flex gap-2"><dt className="font-semibold">Teléfono:</dt><dd>{shelter.phone}</dd></div>}
      </dl>
      {shelter.status !== 'suspended' && (
        <button type="button" className={`btn mt-5 w-full ${rejected ? '' : 'btn-ghost'}`} onClick={() => setEditing(true)}>
          {rejected ? 'Corregir y volver a enviar' : 'Editar los datos'}
        </button>
      )}
    </section>
  )
}
