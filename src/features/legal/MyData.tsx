import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { deleteError, exportFileName } from './legal'

/** Download everything the site keeps about you, or delete your account (Ley 25.326). */
export default function MyData({ canDelete = true }: { canDelete?: boolean }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function download() {
    setError('')
    const { data, error } = await supabase.rpc('export_my_data')
    if (error) { setError('No pudimos preparar tus datos. Probá de nuevo.'); return }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: exportFileName(new Date()) })
    a.click()
    URL.revokeObjectURL(url)
  }

  async function remove() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('delete_my_account')
    if (error) { setError(deleteError(error)); setBusy(false); setConfirming(false); return }
    // The server no longer knows this session and answers 403; the client clears it all the same.
    await supabase.auth.signOut({ scope: 'local' })
    window.location.replace('#/')
  }

  return (
    <section className="mt-8 border-t border-line pt-4 text-sm" aria-label="Tus datos">
      <h2 className="font-bold">Tus datos</h2>
      <div className="mt-2 flex flex-wrap gap-x-4">
        <button type="button" className="min-h-11 cursor-pointer font-semibold text-leaf underline" onClick={() => void download()}>
          Descargar mis datos
        </button>
        {canDelete && !confirming && (
          <button type="button" className="min-h-11 cursor-pointer font-semibold text-alert underline" onClick={() => setConfirming(true)}>
            Borrar mi cuenta
          </button>
        )}
      </div>
      {confirming && (
        <div className="card mt-2 p-4" role="alertdialog" aria-labelledby="delete-title">
          <p id="delete-title" className="font-bold">¿Borramos tu cuenta?</p>
          <p className="mt-1 text-muted">Tus solicitudes pendientes se cancelan y los refugios dejan de ver tu nombre y tu teléfono. No se puede deshacer.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn bg-alert" disabled={busy} onClick={() => void remove()}>{busy ? 'Borrando…' : 'Sí, borrar mi cuenta'}</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirming(false)}>No, volver</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 font-semibold text-alert">{error}</p>}
      {!canDelete && <p className="mt-1 text-muted">Para cerrar tu refugio y borrar la cuenta, escribinos al correo de la <a className="underline" href="#/privacidad">política de privacidad</a>.</p>}
    </section>
  )
}
