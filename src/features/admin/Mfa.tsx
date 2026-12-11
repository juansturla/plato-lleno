import { useEffect, useState } from 'react'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import { mfaStep } from './admin'

type Setup = { factorId: string; qr: string; secret: string }

/** Admins confirm each session with an authenticator app. The first time, they set one up. */
export default function Mfa() {
  const { reload } = useSession()
  const [step, setStep] = useState<'loading' | 'enroll' | 'verify'>('loading')
  const [factorId, setFactorId] = useState('')
  const [setup, setSetup] = useState<Setup | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let stale = false
    void (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors()
      if (stale) return
      if (error || !data) { setError('No pudimos revisar tu verificación. Recargá la página.'); return }
      const next = mfaStep(data.all)
      if (next === 'verify') {
        setFactorId(data.totp[0].id)
        setStep('verify')
        return
      }
      // An unfinished setup from before would block a new one.
      for (const f of data.all.filter((f) => f.factor_type === 'totp' && f.status === 'unverified')) {
        await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const enrolled = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Plato Lleno' })
      if (stale) return
      if (enrolled.error) { setError('No pudimos preparar la verificación. Recargá la página.'); return }
      setFactorId(enrolled.data.id)
      setSetup({ factorId: enrolled.data.id, qr: enrolled.data.totp.qr_code, secret: enrolled.data.totp.secret })
      setStep('enroll')
    })()
    return () => { stale = true }
  }, [])

  async function verify() {
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, '') })
    if (error) { setError('Ese código no sirve. Fijate el que muestra la app ahora y probá de nuevo.'); setBusy(false); return }
    await reload()
  }

  return (
    <section className="card mx-auto mt-4 max-w-md p-6">
      <h1 className="text-2xl font-extrabold">Confirmá que sos vos</h1>
      {step === 'loading' && !error && <p role="status" className="mt-2 text-muted">Preparando…</p>}
      {step === 'enroll' && setup && (
        <>
          <p className="mt-2 text-muted">
            Para administrar hace falta una app de verificación (Google Authenticator, 1Password, Authy…). Escaneá este código con la app:
          </p>
          <img src={setup.qr} alt="Código QR para la app de verificación" className="mx-auto mt-4 size-48 rounded-xl bg-white p-2" />
          <p className="mt-2 text-center text-sm text-muted">¿No podés escanear? Escribí esta clave: <code className="break-all text-ink">{setup.secret}</code></p>
        </>
      )}
      {step === 'verify' && <p className="mt-2 text-muted">Escribí el código de 6 números que muestra tu app de verificación.</p>}
      {step !== 'loading' && (
        <form className="mt-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); void verify() }}>
          <label className="label" htmlFor="mfa-code">Código</label>
          <input id="mfa-code" className="field text-center text-2xl tracking-widest" inputMode="numeric" autoComplete="one-time-code"
            maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} required />
          <button className="btn w-full" disabled={busy || code.replace(/\D/g, '').length !== 6}>{busy ? 'Revisando…' : 'Confirmar'}</button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
    </section>
  )
}
