import { useState } from 'react'
import { signIn, useSession } from '../../lib/session'
import { authErrorMessage } from '../adopter/auth'
import Log from './Log'
import Mfa from './Mfa'
import Reports from './Reports'
import Shelters from './Shelters'
import Summary from './Summary'
import Users from './Users'

type Tab = 'summary' | 'shelters' | 'reports' | 'users' | 'log'
const TABS: [Tab, string][] = [['summary', 'Resumen'], ['shelters', 'Refugios'], ['reports', 'Reportes'], ['users', 'Cuentas'], ['log', 'Registro']]

/** The admin panel. The database checks every action too: this page only decides what to show. */
export default function AdminPage() {
  const { loading, signedIn, admin } = useSession()
  const [tab, setTab] = useState<Tab>('summary')

  if (loading) return <p role="status" className="py-16 text-center text-muted">Cargando…</p>
  if (!signedIn) return <AdminSignIn />
  if (admin === 'none') return (
    <section className="card mx-auto mt-4 max-w-md p-6 text-center">
      <h1 className="text-2xl font-extrabold">Esta página es para el equipo</h1>
      <p className="mt-2 text-muted">Tu cuenta no administra Plato Lleno.</p>
      <a className="btn mt-5" href="#/">Ir al inicio</a>
    </section>
  )
  if (admin === 'needs_mfa') return <Mfa />

  return (
    <div className="space-y-5">
      <h1 className="mt-2 text-3xl font-extrabold">Administración</h1>
      <nav aria-label="Secciones de administración" className="card sticky top-2 z-10 flex gap-1 overflow-x-auto p-1 text-sm font-semibold">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-current={tab === id ? 'true' : undefined} onClick={() => setTab(id)}
            className={`min-h-11 shrink-0 cursor-pointer rounded-xl px-3 ${tab === id ? 'bg-ink text-white' : 'hover:bg-paper'}`}>
            {label}
          </button>
        ))}
      </nav>
      {tab === 'summary' && <Summary />}
      {tab === 'shelters' && <Shelters />}
      {tab === 'reports' && <Reports />}
      {tab === 'users' && <Users />}
      {tab === 'log' && <Log />}
    </div>
  )
}

function AdminSignIn() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    setBusy(true)
    setError('')
    const { error } = await signIn(String(data.get('email') ?? '').trim(), String(data.get('password') ?? ''))
    if (error) setError(authErrorMessage(error))
    setBusy(false)
  }

  return (
    <section className="card mx-auto mt-4 max-w-md p-6">
      <h1 className="text-2xl font-extrabold">Ingreso del equipo</h1>
      <form className="mt-5 grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget) }}>
        <div>
          <label className="label" htmlFor="admin-email">Correo</label>
          <input id="admin-email" name="email" className="field" type="email" autoComplete="email" autoCapitalize="none" required />
        </div>
        <div>
          <label className="label" htmlFor="admin-password">Contraseña</label>
          <input id="admin-password" name="password" className="field" type="password" autoComplete="current-password" required />
        </div>
        {error && <p role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Un segundo…' : 'Ingresar'}</button>
      </form>
    </section>
  )
}
