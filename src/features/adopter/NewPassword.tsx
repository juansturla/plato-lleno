import { useState } from 'react'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import { authErrorMessage, MIN_PASSWORD, newPasswordError } from './auth'

/** Where a password reset link lands (supabase.ts sends it here): choose a new password. */
export default function NewPassword() {
  const { loading, signedIn, anonymous, profiles } = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function save(form: HTMLFormElement) {
    const password = String(new FormData(form).get('password') ?? '')
    const problem = newPasswordError(password)
    if (problem) { setError(problem); form.querySelector('input')?.focus(); return }
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(authErrorMessage(error))
    else setDone(true)
  }

  if (loading) return <p className="py-16 text-center text-muted" role="status">Cargando…</p>

  if (done) return (
    <section className="card mx-auto mt-4 max-w-md p-6 text-center" role="status">
      <p className="text-5xl" aria-hidden="true">🔑</p>
      <h1 className="mt-3 text-2xl font-extrabold">Listo, cambiaste tu contraseña</h1>
      <a className="btn mt-5 w-full" href={profiles.shelter ? '#/shelter' : '#/'}>{profiles.shelter ? 'Ir a mi refugio' : 'Ir al inicio'}</a>
    </section>
  )

  if (!signedIn || anonymous) return (
    <section className="card mx-auto mt-4 max-w-md p-6 text-center">
      <p className="text-5xl" aria-hidden="true">⌛</p>
      <h1 className="mt-3 text-2xl font-extrabold">Este enlace ya no sirve</h1>
      <p className="mt-2 text-muted">Los enlaces para cambiar la contraseña duran una hora y sirven una sola vez. Pedí uno nuevo.</p>
      <a className="btn mt-5 w-full" href="#/login/shelter">Pedir otro enlace</a>
    </section>
  )

  return (
    <section className="card mx-auto mt-4 max-w-md p-6">
      <h1 className="text-2xl font-extrabold">Elegí tu nueva contraseña</h1>
      <form noValidate className="mt-5 grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(e.currentTarget) }}>
        <div>
          <label className="label" htmlFor="new-password">Nueva contraseña</label>
          <input id="new-password" name="password" className="field" type="password" autoComplete="new-password"
            aria-invalid={error ? true : undefined} aria-describedby="new-password-hint" />
          <p id="new-password-hint" className="mt-1 text-sm text-muted">Al menos {MIN_PASSWORD} caracteres.</p>
        </div>
        {error && <p role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Un segundo…' : 'Guardar contraseña'}</button>
      </form>
    </section>
  )
}
