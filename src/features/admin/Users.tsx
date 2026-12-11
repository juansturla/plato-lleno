import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { ago } from '../shelter/text'
import Act from './Act'

type Found = {
  user_id: string; email: string | null; created_at: string; names: string | null; roles: string[]
  suspended: boolean; shelter_id: string | null; shelter_name: string | null
}
const ROLE: Record<string, string> = { shelter: 'Refugio', adopter: 'Adoptante' }

export default function Users() {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found[] | null>(null)
  const [error, setError] = useState(false)

  async function search(q = query) {
    if (q.trim().length < 2) return
    setError(false)
    const { data, error } = await supabase.rpc('admin_find_users', { p_query: q.trim() })
    if (error) setError(true)
    else setFound(data as Found[])
  }

  return (
    <section aria-label="Cuentas" className="space-y-4">
      <form className="flex gap-2" role="search" onSubmit={(e) => { e.preventDefault(); void search() }}>
        <label className="sr-only" htmlFor="user-search">Buscar por correo, nombre o refugio</label>
        <input id="user-search" className="field" type="search" placeholder="Correo, nombre o refugio" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn shrink-0" disabled={query.trim().length < 2}>Buscar</button>
      </form>
      {error && <p role="alert" className="text-alert">No pudimos buscar. Probá de nuevo.</p>}
      {found?.length === 0 && <p className="card p-6 text-center text-muted">No encontramos cuentas con “{query.trim()}”.</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {found?.map((u) => (
          <li key={u.user_id} className="card p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold wrap-anywhere">{u.email ?? 'Sin correo (adoptante sin cuenta)'}</p>
                <p className="text-sm text-muted wrap-anywhere">{[u.names, ...u.roles.map((r) => ROLE[r] ?? r)].filter(Boolean).join(' · ')}</p>
                <p className="text-sm text-muted">Creada {ago(u.created_at)}</p>
                {u.shelter_id && <a className="text-sm font-semibold text-leaf underline" href={`#/refugio/${u.shelter_id}`}>{u.shelter_name}</a>}
              </div>
              {u.suspended && <span className="chip shrink-0 border-alert text-alert">Suspendida</span>}
            </div>
            <div className="mt-3">
              <Act label={u.suspended ? 'Reactivar cuenta' : 'Suspender cuenta'} needsNote={!u.suspended} danger={!u.suspended}
                notePrompt="Motivo (queda en el registro)" onAct={async (note) => {
                  const result = await supabase.rpc('set_user_suspended', { p_user_id: u.user_id, p_suspended: !u.suspended, p_note: note || null })
                  await search()
                  return result
                }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
