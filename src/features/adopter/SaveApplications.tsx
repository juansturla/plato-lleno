import { useState } from 'react'
import { sendSignInLink } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import { authErrorMessage } from './auth'
import { saveMergeToken } from './merge'

type State = { step: 'form' } | { step: 'confirm'; email: string } | { step: 'merge'; email: string }

/**
 * For a visitor who applied without an account: an email keeps their applications if they change phone.
 * A new email turns the anonymous session into an account. An email that already has one gets a sign-in link,
 * and the applications move over when it opens (useFinishMerge).
 */
export default function SaveApplications() {
  const [state, setState] = useState<State>({ step: 'form' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(form: HTMLFormElement) {
    const email = String(new FormData(form).get('email') ?? '').trim()
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Escribí un correo válido.'); return }
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${window.location.origin}/#/me` })
    if (!error) setState({ step: 'confirm', email })
    else if (error.code === 'email_exists') await mergeInto(email)
    else setError(authErrorMessage(error))
    setBusy(false)
  }

  async function mergeInto(email: string) {
    const token = await supabase.rpc('start_merge')
    if (token.error) { setError('No pudimos guardarlas. Probá de nuevo.'); return }
    saveMergeToken(token.data as string)
    const { error } = await sendSignInLink(email, false)
    if (error) setError(authErrorMessage(error))
    else setState({ step: 'merge', email })
  }

  if (state.step !== 'form') return (
    <section className="card mt-4 border-leaf p-4" role="status">
      <p className="text-lg font-bold">💌 Revisá tu correo</p>
      <p className="mt-1 text-muted">
        {state.step === 'confirm'
          ? <>Te mandamos un enlace a <strong className="break-all text-ink">{state.email}</strong>. Abrilo en este teléfono y tus solicitudes quedan guardadas.</>
          : <>Ese correo ya tiene una cuenta. Te mandamos un enlace a <strong className="break-all text-ink">{state.email}</strong>: abrilo en este teléfono y sumamos estas solicitudes a tu cuenta.</>}
      </p>
    </section>
  )

  return (
    <section className="card mt-4 p-4" aria-label="Guardar mis solicitudes">
      <h2 className="text-lg font-bold">Guardá tus solicitudes con tu correo</h2>
      <p className="mt-1 text-muted">Por ahora quedan solo en este teléfono. Con tu correo las podés ver desde cualquier teléfono o compu.</p>
      <form noValidate className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void save(e.currentTarget) }}>
        <label className="sr-only" htmlFor="save-email">Correo</label>
        <input id="save-email" name="email" className="field min-w-0 flex-1" type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
          placeholder="tu@correo.com" aria-invalid={error ? true : undefined} aria-describedby={error ? 'save-email-error' : undefined} />
        <button className="btn" disabled={busy}>{busy ? 'Un segundo…' : 'Guardar'}</button>
      </form>
      {error && <p id="save-email-error" role="alert" className="mt-2 text-sm font-semibold text-alert">{error}</p>}
    </section>
  )
}
