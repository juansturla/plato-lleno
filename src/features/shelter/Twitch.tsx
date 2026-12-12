import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { twitchChannelUrl, twitchResultFrom } from '../public/stream'

const FUNCTIONS = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1`

/** Connect the shelter's Twitch channel, so its page shows when it's live; or take it off. */
export default function Twitch({ login, live, reload }: { login: string | null; live: boolean; reload: () => Promise<void> }) {
  const [result] = useState(() => twitchResultFrom(window.location.hash))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)

  async function connect() {
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('start_twitch_connect')
    if (error || !data) { setError('No pudimos empezar. Probá de nuevo.'); setBusy(false); return }
    window.location.assign(`${FUNCTIONS}/twitch-connect?start=${encodeURIComponent(data as string)}`)
  }

  async function disconnect() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('disconnect_my_twitch')
    if (error) setError('No pudimos desconectar Twitch. Probá de nuevo.')
    else { setConfirming(false); await reload() }
    setBusy(false)
  }

  return (
    <section className="card space-y-3 p-5" aria-labelledby="twitch-title">
      {result && login && (
        <p role="status" className={`rounded-xl px-3 py-2 font-semibold ${result.ok ? 'bg-leaf/10 text-leaf' : 'bg-alert/10 text-alert'}`}>{result.text}</p>
      )}
      {result && !login && !result.ok && <p role="status" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{result.text}</p>}
      <h2 id="twitch-title" className="text-lg font-extrabold">Transmisión en vivo</h2>
      {login ? (
        <>
          <p className="text-muted">
            Conectado a{' '}
            <a className="font-semibold text-leaf underline" href={twitchChannelUrl(login)} target="_blank" rel="noreferrer">twitch.tv/{login}</a>.{' '}
            {live ? <strong className="text-ink">Estás en vivo: tu página lo muestra.</strong> : 'Cuando transmitas, tu página lo va a mostrar.'}
          </p>
          {error && <p role="alert" className="font-semibold text-alert">{error}</p>}
          {confirming ? (
            <div className="space-y-2 rounded-xl border border-line p-3" role="group" aria-label="Desconectar Twitch">
              <p className="text-sm">Tu página deja de mostrar tu canal de Twitch.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn bg-alert!" disabled={busy} onClick={() => void disconnect()}>
                  {busy ? 'Desconectando…' : 'Sí, desconectar'}
                </button>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirming(false)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <button type="button" className="cursor-pointer text-sm font-semibold text-muted underline" onClick={() => setConfirming(true)}>
              Desconectar Twitch
            </button>
          )}
        </>
      ) : (
        <>
          <p className="text-muted">
            ¿Transmitís a tus animales por Twitch? Conectá tu canal: cuando estés en vivo, tu página lo muestra.
            Entrás con tu cuenta de Twitch para probar que el canal es tuyo; no pedimos ningún permiso.
          </p>
          {error && <p role="alert" className="font-semibold text-alert">{error}</p>}
          <button type="button" className="btn w-full sm:w-auto" disabled={busy} onClick={() => void connect()}>
            {busy ? 'Abriendo Twitch…' : 'Conectar Twitch'}
          </button>
        </>
      )}
    </section>
  )
}
