import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { feeSuggestion, mpResultFrom, mpStatus, percent, type MyPayments } from './payments'
import { ars } from './text'

const FUNCTIONS = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1`
const RATES = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5]
const monthName = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** Connect Mercado Pago (again, if it stopped working), choose the optional fee that keeps the site running, or disconnect. */
export default function MercadoPago({ payments, reload }: { payments: MyPayments; reload: () => Promise<void> }) {
  const [result, setResult] = useState(() => mpResultFrom(window.location.hash))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const status = mpStatus(payments)

  async function disconnect() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('disconnect_my_mp')
    if (error) setError('No pudimos desconectar Mercado Pago. Probá de nuevo.')
    else {
      setConfirming(false)
      setResult(mpResultFrom('#?mp=disconnected'))
      await reload()
    }
    setBusy(false)
  }

  async function connect() {
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('start_mp_connect')
    if (error || !data) { setError('No pudimos empezar. Probá de nuevo.'); setBusy(false); return }
    window.location.assign(`${FUNCTIONS}/mp-connect?start=${encodeURIComponent(data as string)}`)
  }

  async function setFee(value: number) {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('set_my_fee', { p_percent: value })
    if (error) setError('No pudimos guardar el aporte. Probá de nuevo.')
    else await reload()
    setBusy(false)
  }

  const banner = result && (
    <p role="status" className={`rounded-xl px-3 py-2 font-semibold ${result.ok ? 'bg-leaf/10 text-leaf' : 'bg-alert/10 text-alert'}`}>{result.text}</p>
  )

  const connectButton = (text: string) => (
    <button type="button" className="btn w-full sm:w-auto" disabled={busy} onClick={() => void connect()}>
      {busy ? 'Abriendo Mercado Pago…' : text}
    </button>
  )

  if (status === 'none') return (
    <section className="card space-y-3 p-5" aria-labelledby="mp-title">
      {banner}
      <h2 id="mp-title" className="text-lg font-extrabold">Recibí donaciones</h2>
      <p className="text-muted">
        Conectá la cuenta de Mercado Pago del refugio: las donaciones van directo ahí, para la comida o lo que el refugio necesite.
        Plato Lleno nunca toca el dinero.
      </p>
      {error && <p role="alert" className="font-semibold text-alert">{error}</p>}
      {connectButton('Conectar Mercado Pago')}
    </section>
  )

  const disconnectPart = confirming ? (
    <div className="space-y-2 rounded-xl border border-line p-3" role="group" aria-label="Desconectar Mercado Pago">
      <p className="text-sm">
        Tu página deja de ofrecer donaciones. Las donaciones que ya recibiste siguen en tu cuenta y en esta lista.
        Para quitarle el permiso a Plato Lleno también desde Mercado Pago, hacelo en tu cuenta de Mercado Pago.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn bg-alert!" disabled={busy} onClick={() => void disconnect()}>
          {busy ? 'Desconectando…' : 'Sí, desconectar'}
        </button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirming(false)}>Cancelar</button>
      </div>
    </div>
  ) : (
    <button type="button" className="cursor-pointer text-sm font-semibold text-muted underline" onClick={() => setConfirming(true)}>
      Desconectar Mercado Pago
    </button>
  )

  const fee = Number(payments.fee_percent ?? 0)
  const suggestion = feeSuggestion(fee, payments.suggested_percent, payments.received_30d)
  const rates = [...new Set([...RATES, fee, Number(payments.suggested_percent)])].sort((a, b) => a - b)
  return (
    <section className="card space-y-4 p-5" aria-labelledby="mp-title">
      {banner}
      <div>
        <h2 id="mp-title" className="text-lg font-extrabold">Donaciones por Mercado Pago</h2>
        {status === 'broken'
          ? <p className="text-muted">En los últimos 30 días recibiste <strong className="text-ink">{ars(payments.received_30d)}</strong>.</p>
          : <p className="text-muted">Conectado. En los últimos 30 días recibiste <strong className="text-ink">{ars(payments.received_30d)}</strong>.</p>}
      </div>
      {status === 'broken' && (
        <div role="alert" className="space-y-3 rounded-xl bg-alert/10 p-3">
          <p className="font-semibold text-alert">
            La conexión con Mercado Pago dejó de funcionar (quizás se quitó el permiso desde Mercado Pago). Tu página no ofrece donar hasta que la reconectes.
          </p>
          {connectButton('Reconectar Mercado Pago')}
        </div>
      )}
      <div>
        <h3 className="font-bold">Aporte para mantener el sitio, sin fines de lucro</h3>
        <p className="mt-1 text-sm text-muted">
          Un porcentaje de cada donación que Mercado Pago descuenta y manda a Plato Lleno, para pagar el servidor y la base de datos.
          Es opcional: elegilo vos, y cambialo cuando quieras.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="label mb-0" htmlFor="fee">Tu aporte</label>
          <select id="fee" className="field w-auto" value={fee} disabled={busy} onChange={(e) => void setFee(Number(e.target.value))}>
            {rates.map((r) => <option key={r} value={r}>{percent(r)}</option>)}
          </select>
        </div>
        {suggestion && (
          <p className="mt-2 rounded-xl bg-feed/20 px-3 py-2 text-sm">
            {suggestion}{' '}
            <button type="button" className="cursor-pointer font-semibold underline" disabled={busy}
              onClick={() => void setFee(Number(payments.suggested_percent))}>Usar {percent(payments.suggested_percent)}</button>
          </p>
        )}
        {error && <p role="alert" className="mt-2 font-semibold text-alert">{error}</p>}
      </div>
      <table className="w-full text-sm">
        <caption className="mb-1 text-left font-bold">Por mes</caption>
        <thead><tr className="text-left text-muted"><th className="py-1 font-semibold">Mes</th><th className="text-right font-semibold">Recibido</th><th className="text-right font-semibold">Aporte</th></tr></thead>
        <tbody className="tabular-nums">
          {payments.months.map((m) => (
            <tr key={m.month} className="border-t border-line">
              <td className="py-1.5 first-letter:uppercase">{monthName.format(new Date(m.month))}</td>
              <td className="text-right">{ars(m.received)}</td>
              <td className="text-right">{ars(m.fees)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {disconnectPart}
    </section>
  )
}
