import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { ars } from '../shelter/text'
import { PURPOSE, type Purpose } from '../shelter/payments'
import { donationAmount, giveError, PRESETS } from './give'

/**
 * Donate to a shelter through Mercado Pago: the money goes straight to the shelter's account, for its food or for
 * whatever it needs most. On a pet's page, `pet` only says who lives there. Leaves the site to pay.
 */
export default function GiveBox({ shelter, pet }: { shelter: { id: string; name: string }; pet?: { name: string } }) {
  const [choice, setChoice] = useState<number | 'other'>(PRESETS[1])
  const [other, setOther] = useState('')
  const [purpose, setPurpose] = useState<Purpose>('food')
  const [donor, setDonor] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const picked = donationAmount(choice, other)

  async function give(e: FormEvent) {
    e.preventDefault()
    if ('error' in picked) { setError(picked.error); return }
    setBusy(true)
    setError('')
    const { data, error } = await supabase.functions.invoke('create-donation', {
      body: { shelter_id: shelter.id, amount: picked.amount, purpose, donor_name: donor },
    })
    const url = (data as { url?: string } | null)?.url
    if (error || !url) {
      const code = await (error as { context?: Response } | null)?.context?.json?.().then((b: { error?: string }) => b.error).catch(() => '')
      setError(giveError(code ?? ''))
      setBusy(false)
      return
    }
    window.location.assign(url)
  }

  const radio = 'grid min-h-12 cursor-pointer place-items-center rounded-xl border-2 border-line px-2 text-center font-semibold has-checked:border-ink has-checked:bg-feed/25 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf'
  return (
    <section className="card p-5" aria-label={`Doná a ${shelter.name}`}>
      <h2 className="text-2xl leading-tight font-extrabold">Ayudá a {shelter.name}</h2>
      <p className="mt-1 text-muted">
        {pet ? `${pet.name} vive ahí. ` : ''}Tu donación va directo al refugio, por Mercado Pago, y ayuda a todos sus animales.
      </p>
      <form onSubmit={(e) => void give(e)} className="mt-4 grid gap-4">
        <fieldset>
          <legend className="label">¿Para qué?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['food', 'general'] as const).map((p) => (
              <label key={p} className={radio}>
                <input type="radio" name="purpose" className="sr-only" checked={purpose === p} onChange={() => setPurpose(p)} />
                {PURPOSE[p]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="label">¿Cuánto?</legend>
          <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-4">
            {PRESETS.map((a) => (
              <label key={a} className={radio}>
                <input type="radio" name="amount" className="sr-only" checked={choice === a} onChange={() => { setChoice(a); setError('') }} />
                {ars(a)}
              </label>
            ))}
            <label className={radio}>
              <input type="radio" name="amount" className="sr-only" checked={choice === 'other'} onChange={() => setChoice('other')} />
              Otro
            </label>
          </div>
          {choice === 'other' && (
            <div className="mt-2">
              <label className="sr-only" htmlFor="give-other">Monto en pesos</label>
              <input id="give-other" className="field" inputMode="numeric" placeholder="Monto en pesos" value={other} autoFocus
                onChange={(e) => { setOther(e.target.value); setError('') }} aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'give-error' : undefined} />
            </div>
          )}
        </fieldset>
        <div>
          <label className="label" htmlFor="give-donor">Tu nombre (opcional)</label>
          <input id="give-donor" className="field" maxLength={40} autoComplete="name" value={donor} onChange={(e) => setDonor(e.target.value)}
            placeholder="Así te ve el refugio" />
        </div>
        {error && <p id="give-error" role="alert" className="rounded-xl bg-alert/10 px-3 py-2 font-semibold text-alert">{error}</p>}
        <button className="btn btn-feed w-full" disabled={busy}>
          {busy ? 'Abriendo Mercado Pago…' : 'amount' in picked ? `Donar ${ars(picked.amount)}` : 'Donar'}
        </button>
        <p className="text-center text-sm text-muted">
          Al donar aceptás los <a className="underline" href="#/terminos" target="_blank" rel="noreferrer">términos</a>.
        </p>
      </form>
    </section>
  )
}
