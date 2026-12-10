import { useEffect, useRef, useState, type ReactNode } from 'react'
import { friendlyError } from './text'

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl border border-alert/30 bg-alert/5 px-3 py-2 text-sm text-alert">{children}</p>
}

type ControlProps = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

/** A label, its control and its error, tied together for screen readers. */
export function Field({ id, label, error, children }: {
  id: string; label: string; error?: string; children: (props: ControlProps) => ReactNode
}) {
  const errorId = `${id}-error`
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {children({ id, ...(error && { 'aria-invalid': true as const, 'aria-describedby': errorId }) })}
      {error && <p id={errorId} className="mt-1 text-sm text-alert">{error}</p>}
    </div>
  )
}

/** Modal confirmation. The native dialog traps focus, gives it back and closes with Esc. */
export function Confirm({ title, children, action, danger, onConfirm, onClose }: {
  title: string; children: ReactNode; action: string; danger?: boolean
  onConfirm: () => Promise<void>; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      ref.current?.close()
    } catch (e) {
      setError(friendlyError(e))
      setBusy(false)
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="confirm-title" onClose={onClose} onCancel={(e) => { if (busy) e.preventDefault() }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-5 text-ink shadow-xl backdrop:bg-ink/50">
      <h2 id="confirm-title" className="text-lg font-bold">{title}</h2>
      <div className="mt-2 text-muted">{children}</div>
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => ref.current?.close()}>Cancelar</button>
        <button type="button" className={`btn ${danger ? 'bg-alert' : ''}`} disabled={busy} onClick={() => void confirm()}>
          {busy ? 'Un momento…' : action}
        </button>
      </div>
    </dialog>
  )
}
