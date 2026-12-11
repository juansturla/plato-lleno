import { useEffect, useState } from 'react'
import { createProfile, sendSignInLink, signIn, signUp, useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import type { Role } from '../../lib/types'
import { homeFor } from './afterLogin'
import { authErrorMessage, validateAuth, type AuthErrors } from './auth'
import Field from './Field'
import { focusFirstError } from './focusFirstError'
import { saveMergeToken } from './merge'
import { OneClickButtons } from './OneClick'

const COPY = {
  adopter: {
    emoji: '🏡', look: 'bg-leaf text-white', title: 'Tu próximo mejor amigo te espera',
    text: 'Ingresá para pedir la adopción y seguir tu solicitud en vivo.',
    nameLabel: 'Tu nombre', other: '¿Sos de un refugio?', otherLink: 'Ingresá por acá',
  },
  shelter: {
    emoji: '🐶', look: 'bg-feed text-ink', title: 'Entrá a tu refugio',
    text: 'Publicá tus animales, recibí solicitudes de adopción y mirá llegar las donaciones.',
    nameLabel: 'Nombre de quien administra', other: '¿Querés adoptar?', otherLink: 'Ingresá por acá',
  },
}

/** Replaces the page instead of adding one, so "back" doesn't return to the sign-in. */
const leaveTo = (hash: string) => window.location.replace(hash)

export default function Login({ role }: { role: Role }) {
  const session = useSession()
  const { loading, profiles } = session
  // An anonymous visitor (applied without an account) signs in like anyone else: it can't hold a shelter.
  const signedIn = session.signedIn && !session.anonymous
  const [isSignUp, setIsSignUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [entered, setEntered] = useState(false) // signed in, waiting for the session
  const [confirmEmail, setConfirmEmail] = useState('')
  const [forgot, setForgot] = useState(false)
  const [errors, setErrors] = useState<AuthErrors>({})
  const [error, setError] = useState('')
  const copy = COPY[role]
  const other: Role = role === 'shelter' ? 'adopter' : 'shelter'
  const ready = !loading && signedIn && !!profiles[role]
  const otherProfile = profiles[other]

  useEffect(() => {
    if (ready && window.location.hash.startsWith('#/login')) leaveTo(homeFor(role))
  }, [ready, role])

  async function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const values = {
      name: String(data.get('name') ?? '').trim(),
      email: String(data.get('email') ?? '').trim(),
      password: String(data.get('password') ?? ''),
    }
    const found = validateAuth(values, isSignUp)
    setErrors(found)
    setError('')
    if (Object.keys(found).length) { focusFirstError(form, found); return }
    setBusy(true)
    try {
      const result = isSignUp
        ? await signUp(values.email, values.password, values.name, role)
        : await signIn(values.email, values.password)
      if (result.error) setError(authErrorMessage(result.error))
      else if (!result.data.session) setConfirmEmail(values.email)
      else setEntered(true)
    } catch (e) {
      setError(authErrorMessage(e))
    }
    setBusy(false)
  }

  function switchMode(next: boolean) {
    setIsSignUp(next)
    setErrors({})
    setError('')
  }

  if (ready || (signedIn && loading)) return <p className="py-16 text-center text-muted" role="status">Entrando…</p>
  if (signedIn) return <AddProfile role={role} knownName={otherProfile?.name} />
  if (role === 'adopter') return <AdopterSignIn />

  if (forgot) return <ForgotPassword onBack={() => setForgot(false)} />

  if (confirmEmail) {
    return (
      <section className="card mx-auto mt-4 max-w-md p-6 text-center" role="status">
        <p className="text-5xl" aria-hidden="true">💌</p>
        <h1 className="mt-3 text-2xl font-extrabold">Revisá tu correo</h1>
        <p className="mt-2 text-muted">
          Te mandamos un enlace a <strong className="break-all text-ink">{confirmEmail}</strong>. Confirmá tu cuenta y volvé para ingresar.
        </p>
        <button className="btn mt-5 w-full" onClick={() => { setConfirmEmail(''); switchMode(false) }}>Ya la confirmé</button>
      </section>
    )
  }

  const working = busy || entered
  return (
    <section className="card mx-auto mt-4 max-w-md overflow-hidden">
      <div className={`p-6 ${copy.look}`}>
        <p className="text-4xl" aria-hidden="true">{copy.emoji}</p>
        <h1 className="mt-2 text-2xl leading-tight font-extrabold text-balance">{copy.title}</h1>
        <p className="mt-2">{copy.text}</p>
      </div>

      <div className="p-6">
        <OneClickButtons role={role} disabled={working} />
        <div className="grid grid-cols-2 gap-1 rounded-full bg-paper p-1" role="group" aria-label="Tipo de ingreso">
          {[false, true].map((value) => (
            <button key={String(value)} type="button" aria-pressed={isSignUp === value} disabled={working}
              onClick={() => switchMode(value)}
              className={`min-h-11 cursor-pointer rounded-full font-semibold ${isSignUp === value ? 'bg-white shadow-sm' : 'text-muted'}`}>
              {value ? 'Crear cuenta' : 'Ingresar'}
            </button>
          ))}
        </div>

        <form noValidate className="mt-5 grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget) }}>
          {isSignUp && (
            <Field label={copy.nameLabel} name="name" error={errors.name}>
              <input autoComplete="name" maxLength={80} required />
            </Field>
          )}
          <Field label="Correo" name="email" error={errors.email}>
            <input type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required />
          </Field>
          <Field label="Contraseña" name="password" error={errors.password} hint={isSignUp ? 'Al menos 8 caracteres.' : undefined}>
            <input type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} required />
          </Field>
          {!isSignUp && (
            <button type="button" className="-mt-2 cursor-pointer justify-self-start py-1 text-sm font-semibold text-leaf underline"
              onClick={() => setForgot(true)}>¿Olvidaste tu contraseña?</button>
          )}
          {error && <p role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
          <button className="btn w-full" disabled={working}>
            {working ? 'Un segundo…' : isSignUp ? 'Crear mi cuenta' : 'Ingresar'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-muted">
          {copy.other}{' '}
          <a href={`#/login/${other}`} className="inline-block py-2 font-semibold text-leaf underline">{copy.otherLink}</a>
        </p>
      </div>
    </section>
  )
}

/** Signed in without this profile yet: the same login adds it. */
function AddProfile({ role, knownName }: { role: Role; knownName?: string }) {
  const { reload } = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function add(form: HTMLFormElement) {
    const name = String(new FormData(form).get('name') ?? '').trim()
    if (!name) { setError('Decinos tu nombre.'); return }
    setBusy(true)
    const { error } = await createProfile(role, name)
    // 23505: it already existed, so loading it is enough.
    if (error && error.code !== '23505') setError(authErrorMessage(error))
    else await reload()
    setBusy(false)
  }

  return (
    <section className="card mx-auto mt-4 max-w-md p-6">
      <p className="text-5xl" aria-hidden="true">👋</p>
      <h1 className="mt-3 text-2xl font-extrabold">{knownName ? `¡Hola, ${knownName}!` : '¡Hola!'}</h1>
      <p className="mt-2 text-muted">
        {role === 'shelter'
          ? 'Todavía no tenés un perfil de refugio. Lo sumamos a tu cuenta, separado del de adoptante.'
          : 'Todavía no tenés un perfil para adoptar. Lo sumamos a tu cuenta, separado del de refugio.'}
      </p>
      <form noValidate className="mt-5 grid gap-4" onSubmit={(e) => { e.preventDefault(); void add(e.currentTarget) }}>
        <Field label={COPY[role].nameLabel} name="name">
          <input autoComplete="name" maxLength={80} defaultValue={role === 'adopter' ? '' : knownName} required />
        </Field>
        {error && <p role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
        <button className="btn w-full" disabled={busy}>
          {busy ? 'Un segundo…' : role === 'shelter' ? 'Crear perfil de refugio' : 'Crear perfil de adoptante'}
        </button>
      </form>
    </section>
  )
}

/**
 * Adopters don't need an account to apply. This only brings back applications saved with an email, with a
 * one-time link. If this phone has applications of its own, they move to that account too.
 */
function AdopterSignIn() {
  const { anonymous, profiles } = useSession()
  const [sentTo, setSentTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(form: HTMLFormElement) {
    const email = String(new FormData(form).get('email') ?? '').trim()
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Escribí un correo válido.'); return }
    setBusy(true)
    setError('')
    if (anonymous && profiles.adopter) {
      const token = await supabase.rpc('start_merge')
      if (!token.error) saveMergeToken(token.data as string)
    }
    const { error } = await sendSignInLink(email, false)
    setBusy(false)
    if (!error) setSentTo(email)
    else if (error.code === 'otp_disabled' || error.code === 'signup_disabled') setError('No encontramos solicitudes guardadas con ese correo.')
    else setError(authErrorMessage(error))
  }

  if (sentTo) return (
    <section className="card mx-auto mt-4 max-w-md p-6 text-center" role="status">
      <p className="text-5xl" aria-hidden="true">💌</p>
      <h1 className="mt-3 text-2xl font-extrabold">Revisá tu correo</h1>
      <p className="mt-2 text-muted">Te mandamos un enlace a <strong className="break-all text-ink">{sentTo}</strong>. Abrilo en este teléfono para ver tus solicitudes.</p>
    </section>
  )

  return (
    <section className="card mx-auto mt-4 max-w-md overflow-hidden">
      <div className={`p-6 ${COPY.adopter.look}`}>
        <p className="text-4xl" aria-hidden="true">{COPY.adopter.emoji}</p>
        <h1 className="mt-2 text-2xl leading-tight font-extrabold text-balance">Tus solicitudes, desde cualquier lado</h1>
        <p className="mt-2">Para adoptar no hace falta cuenta. Si guardaste tus solicitudes con tu correo, te mandamos un enlace para verlas.</p>
      </div>
      <form noValidate className="grid gap-4 p-6" onSubmit={(e) => { e.preventDefault(); void send(e.currentTarget) }}>
        <div>
          <label className="label" htmlFor="adopter-email">Correo</label>
          <input id="adopter-email" name="email" className="field" type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'adopter-email-error' : undefined} />
        </div>
        {error && <p id="adopter-email-error" role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Enviando…' : 'Mandame el enlace'}</button>
        <a className="text-center font-semibold text-leaf underline" href="#/">Ver animales para adoptar</a>
      </form>
    </section>
  )
}

/** Sends a link to choose a new password. It says the same whether or not the account exists. */
function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [sentTo, setSentTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(form: HTMLFormElement) {
    const email = String(new FormData(form).get('email') ?? '').trim()
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Escribí un correo válido.'); return }
    setBusy(true)
    setError('')
    // The link comes back with ?code=; supabase.ts then opens #/password.
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/` })
    setBusy(false)
    if (error) setError(authErrorMessage(error))
    else setSentTo(email)
  }

  if (sentTo) return (
    <section className="card mx-auto mt-4 max-w-md p-6 text-center" role="status">
      <p className="text-5xl" aria-hidden="true">💌</p>
      <h1 className="mt-3 text-2xl font-extrabold">Revisá tu correo</h1>
      <p className="mt-2 text-muted">Si hay una cuenta con <strong className="break-all text-ink">{sentTo}</strong>, te llega un enlace para elegir una contraseña nueva. Dura una hora.</p>
      <button className="btn btn-ghost mt-5 w-full" onClick={onBack}>Volver a ingresar</button>
    </section>
  )

  return (
    <section className="card mx-auto mt-4 max-w-md p-6">
      <h1 className="text-2xl font-extrabold">¿Olvidaste tu contraseña?</h1>
      <p className="mt-2 text-muted">Escribí el correo de tu cuenta y te mandamos un enlace para elegir una nueva.</p>
      <form noValidate className="mt-5 grid gap-4" onSubmit={(e) => { e.preventDefault(); void send(e.currentTarget) }}>
        <div>
          <label className="label" htmlFor="forgot-email">Correo</label>
          <input id="forgot-email" name="email" className="field" type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'forgot-email-error' : undefined} />
        </div>
        {error && <p id="forgot-email-error" role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Enviando…' : 'Mandame el enlace'}</button>
        <button type="button" className="cursor-pointer py-2 font-semibold text-leaf underline" onClick={onBack}>Volver</button>
      </form>
    </section>
  )
}
