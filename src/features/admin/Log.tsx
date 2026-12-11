import { supabase } from '../../lib/supabase'
import { useLive } from '../../lib/useLive'
import { ago } from '../shelter/text'
import { actionLabel } from './admin'

type Action = { id: string; action: string; target_type: string; target_id: string; note: string | null; created_at: string }

export default function Log() {
  const { data, error } = useLive('admin-log', ['shelters', 'reports'], async () => {
    const { data, error } = await supabase.from('admin_actions').select('id, action, target_type, target_id, note, created_at')
      .order('created_at', { ascending: false }).limit(100)
    if (error) throw error
    return data as Action[]
  })
  if (error) return <p role="alert" className="text-alert">No pudimos cargar el registro.</p>
  if (!data) return <p role="status" className="text-muted">Cargando…</p>
  if (data.length === 0) return <p className="card p-6 text-center text-muted">Todavía no hay acciones.</p>
  return (
    <ol className="card divide-y divide-line" aria-label="Últimas acciones del equipo">
      {data.map((a) => (
        <li key={a.id} className="p-3">
          <p className="font-semibold">{actionLabel(a.action)} <span className="font-normal text-muted">· {ago(a.created_at)}</span></p>
          {a.note && <p className="text-sm wrap-anywhere">{a.note}</p>}
          <p className="text-xs text-muted wrap-anywhere">{a.target_type} {a.target_id}</p>
        </li>
      ))}
    </ol>
  )
}
