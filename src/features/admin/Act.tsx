import { useState } from 'react'
import { noteError } from './admin'

/** A button for an admin action. If the action needs a reason, it asks for one first. */
export default function Act({ label, needsNote, danger, notePrompt = 'Motivo (lo ve el refugio)', onAct }: {
  label: string; needsNote: boolean; danger?: boolean; notePrompt?: string; onAct: (note: string) => Promise<{ error: unknown }>
}) {
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function go() {
    const problem = noteError(note, needsNote)
    setError(problem ?? '')
    if (problem) return
    setBusy(true)
    const { error } = await onAct(note.trim())
    setBusy(false)
    if (error) setError('No se pudo. Puede que alguien más ya lo haya cambiado: recargá.')
    else { setAsking(false); setNote('') }
  }

  if (!asking) return (
    <button type="button" className={`btn px-4 text-sm ${danger ? 'btn-ghost text-alert!' : ''}`}
      onClick={() => (needsNote ? setAsking(true) : void go())} disabled={busy}>
      {busy ? 'Un segundo…' : label}
    </button>
  )
  return (
    <form noValidate className="grid w-full gap-2 rounded-xl bg-paper p-3" onSubmit={(e) => { e.preventDefault(); void go() }}>
      <label className="label">{notePrompt}
        <textarea className="field mt-1 font-normal" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-sm text-alert">{error}</p>}
      <div className="flex gap-2">
        <button className={`btn flex-1 px-4 text-sm ${danger ? 'bg-alert!' : ''}`} disabled={busy}>{busy ? 'Un segundo…' : label}</button>
        <button type="button" className="btn btn-ghost px-4 text-sm" onClick={() => setAsking(false)}>Cancelar</button>
      </div>
    </form>
  )
}
