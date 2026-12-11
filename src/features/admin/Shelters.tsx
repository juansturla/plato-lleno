import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { ShelterStatus } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { ago } from '../shelter/text'
import Act from './Act'
import { SHELTER_STATUS, decisionsFor } from './admin'

export type AdminShelter = {
  id: string; name: string; barrio: string; description: string; phone: string; contact_name: string; address: string
  links: string; cuit: string; status: ShelterStatus; review_note: string | null; reviewed_at: string | null
  created_at: string; owner_id: string; owner_email: string; pets: number
}

const FILTERS: ShelterStatus[] = ['pending', 'approved', 'rejected', 'suspended']

export default function Shelters() {
  const [status, setStatus] = useState<ShelterStatus>('pending')
  const { data, error, reload } = useLive(`admin-shelters:${status}`, ['shelters'], async () => {
    const { data, error } = await supabase.rpc('admin_shelters', { p_status: status })
    if (error) throw error
    return data as AdminShelter[]
  })

  return (
    <section aria-label="Refugios" className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estado">
        {FILTERS.map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
            className={`min-h-11 cursor-pointer rounded-full border px-3.5 font-semibold ${status === s ? 'border-ink bg-ink text-white' : 'border-line bg-white'}`}>
            {SHELTER_STATUS[s]}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-alert">No pudimos cargar los refugios.</p>}
      {!data && !error && <p role="status" className="text-muted">Cargando…</p>}
      {data?.length === 0 && <p className="card p-6 text-center text-muted">No hay refugios en “{SHELTER_STATUS[status]}”.</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {data?.map((s) => <li key={s.id}><ShelterCard shelter={s} reload={reload} /></li>)}
      </ul>
    </section>
  )
}

function ShelterCard({ shelter: s, reload }: { shelter: AdminShelter; reload: () => Promise<void> }) {
  const facts: [string, string][] = [
    ['Persona a cargo', s.contact_name], ['Teléfono', s.phone], ['Correo de la cuenta', s.owner_email], ['Barrio', s.barrio],
    ['Dirección', s.address], ['Redes o sitio', s.links], ['CUIT', s.cuit], ['Mascotas publicadas', String(s.pets)],
  ]
  return (
    <article className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold wrap-anywhere">{s.name}</h2>
          <p className="text-sm text-muted">Se anotó {ago(s.created_at)}</p>
        </div>
        <span className="chip shrink-0">{SHELTER_STATUS[s.status]}</span>
      </div>
      <dl className="mt-3 grid gap-1 text-sm">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex flex-wrap gap-x-2"><dt className="font-semibold">{k}:</dt><dd className="min-w-0 wrap-anywhere">{v}</dd></div>
        ))}
      </dl>
      {s.description && <p className="mt-2 text-sm whitespace-pre-line wrap-anywhere">{s.description}</p>}
      {s.review_note && <p className="mt-2 rounded-xl bg-paper p-2 text-sm"><strong>Motivo:</strong> {s.review_note}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {s.status === 'approved' && <a className="btn btn-ghost px-4 text-sm" href={`#/refugio/${s.id}`}>Ver página</a>}
        {decisionsFor(s.status).map((d) => (
          <Act key={d.decision} label={d.label} needsNote={d.needsNote} danger={d.danger} onAct={async (note) => {
            const result = await supabase.rpc('review_shelter', { p_shelter_id: s.id, p_decision: d.decision, p_note: note || null })
            await reload()
            return result
          }} />
        ))}
      </div>
    </article>
  )
}
