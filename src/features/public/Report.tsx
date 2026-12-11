import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { reportError } from './logic'

/** A quiet link that lets anyone tell the admins something is wrong with a pet or a shelter. */
export default function Report({ type, id, what }: { type: 'pet' | 'shelter'; id: string; what: string }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')

  async function send() {
    const problem = reportError(reason)
    setError(problem ?? '')
    if (problem) return
    setState('sending')
    const { error } = await supabase.rpc('report', { p_target_type: type, p_target_id: id, p_reason: reason.trim() })
    if (error) { setError('No pudimos enviarlo. Probá de nuevo.'); setState('idle') } else setState('sent')
  }

  if (state === 'sent') return <p role="status" className="text-sm text-muted">Gracias. Lo vamos a revisar.</p>
  if (!open) return (
    <button type="button" className="min-h-11 cursor-pointer text-sm text-muted underline" onClick={() => setOpen(true)}>
      Reportar {what}
    </button>
  )
  return (
    <form noValidate className="card grid gap-3 p-4" onSubmit={(e) => { e.preventDefault(); void send() }}>
      <label className="label" htmlFor={`report-${id}`}>¿Qué está mal con {what}?</label>
      <textarea id={`report-${id}`} className="field" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `report-${id}-error` : undefined}
        placeholder="Por ejemplo: la foto es de mi perro, o el refugio no existe" />
      {error && <p id={`report-${id}-error`} role="alert" className="text-sm text-alert">{error}</p>}
      <div className="flex gap-2">
        <button className="btn flex-1" disabled={state === 'sending'}>{state === 'sending' ? 'Enviando…' : 'Enviar'}</button>
        <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setError('') }}>Cancelar</button>
      </div>
    </form>
  )
}
