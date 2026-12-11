import { supabase } from '../../lib/supabase'
import type { Pet } from '../../lib/types'
import { useLive } from '../../lib/useLive'
import { ago } from '../shelter/text'
import Act from './Act'

type Report = { id: string; target_type: 'shelter' | 'pet' | 'user' | 'application'; target_id: string; reason: string; created_at: string }
type HiddenPet = Pick<Pet, 'id' | 'name'> & { hidden_reason: string | null; shelters: { name: string } }

const TARGET = { shelter: 'Refugio', pet: 'Publicación', user: 'Cuenta', application: 'Solicitud' }

async function load() {
  const [reports, hidden] = await Promise.all([
    supabase.from('reports').select('id, target_type, target_id, reason, created_at').is('resolved_at', null).order('created_at'),
    supabase.from('pets').select('id, name, hidden_reason, shelters(name)').not('hidden_at', 'is', null),
  ])
  for (const r of [reports, hidden]) if (r.error) throw r.error
  return { reports: reports.data as Report[], hidden: hidden.data as unknown as HiddenPet[] }
}

export default function Reports() {
  const { data, error, reload } = useLive('admin-reports', ['reports', 'pets'], load)
  if (error) return <p role="alert" className="text-alert">No pudimos cargar los reportes.</p>
  if (!data) return <p role="status" className="text-muted">Cargando…</p>

  const link = (r: Report) => r.target_type === 'pet' ? `#/pet/${r.target_id}` : r.target_type === 'shelter' ? `#/refugio/${r.target_id}` : null
  return (
    <div className="space-y-6">
      <section aria-label="Reportes abiertos">
        <h2 className="text-xl font-extrabold">Reportes abiertos</h2>
        {data.reports.length === 0 && <p className="card mt-3 p-6 text-center text-muted">No hay reportes por revisar.</p>}
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {data.reports.map((r) => (
            <li key={r.id} className="card p-4">
              <p className="text-sm text-muted">{TARGET[r.target_type]} · {ago(r.created_at)}</p>
              <p className="mt-1 whitespace-pre-line wrap-anywhere">{r.reason}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {link(r) && <a className="btn btn-ghost px-4 text-sm" href={link(r)!}>Ver</a>}
                {r.target_type === 'pet' && (
                  <Act label="Ocultar publicación" needsNote danger notePrompt="Motivo (lo ve el refugio)" onAct={async (note) => {
                    const result = await supabase.rpc('set_pet_hidden', { p_pet_id: r.target_id, p_hidden: true, p_note: note })
                    await reload()
                    return result
                  }} />
                )}
                <Act label="Cerrar reporte" needsNote={false} notePrompt="Qué se hizo (opcional)" onAct={async (note) => {
                  const result = await supabase.rpc('resolve_report', { p_report_id: r.id, p_note: note || null })
                  await reload()
                  return result
                }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      {data.hidden.length > 0 && (
        <section aria-label="Publicaciones ocultas">
          <h2 className="text-xl font-extrabold">Publicaciones ocultas</h2>
          <ul className="card mt-3 divide-y divide-line">
            {data.hidden.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="font-semibold wrap-anywhere">{p.name} <span className="font-normal text-muted">· {p.shelters.name}</span></p>
                  {p.hidden_reason && <p className="text-sm text-muted wrap-anywhere">{p.hidden_reason}</p>}
                </div>
                <Act label="Volver a mostrar" needsNote={false} onAct={async () => {
                  const result = await supabase.rpc('set_pet_hidden', { p_pet_id: p.id, p_hidden: false, p_note: null })
                  await reload()
                  return result
                }} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
