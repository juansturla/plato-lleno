import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { DonateResult, Feeding, PetWithShelter, Shelter } from '../../lib/types'
import Bowl from './Bowl'
import { canEat, feedingStep, money } from './logic'
import { Portions } from './parts'
import ShelterPicker from './ShelterPicker'

const AMOUNTS = [1000, 2500, 5000]
const STEPS = ['Pedido', 'Sirviendo', 'Comió']

export type PetToFeed = PetWithShelter & { shelters: Pick<Shelter, 'description'> }
type Props = { pet: PetToFeed; feedings: Feeding[]; used: number; reload: () => Promise<void> }

export default function DonateBox({ pet, feedings, used, reload }: Props) {
  const [amount, setAmount] = useState(AMOUNTS[0])
  const [donor, setDonor] = useState('')
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [result, setResult] = useState<DonateResult | null>(null)

  const adopted = pet.status === 'adopted'
  const full = !canEat(pet, used)

  const feeding = feedings.find((f) => f.id === result?.feeding_id)
  const status = feeding?.status ?? 'pending'
  const inProgress = result?.outcome === 'feeding' && (status === 'pending' || status === 'dispensing')

  // Realtime is the fast path; this keeps the progress moving on bad Wi-Fi.
  useEffect(() => {
    if (!inProgress) return
    const timer = setInterval(() => void reload(), 3000)
    return () => clearInterval(timer)
  }, [inProgress, reload])

  async function donate(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    setFailed(false)
    const { data, error } = await supabase.rpc('donate', { p_pet_id: pet.id, p_amount: amount, p_donor_name: donor.trim() })
    setSending(false)
    if (error) { setFailed(true); return }
    setResult(data as DonateResult)
    void reload()
  }

  return (
    <section className="card overflow-hidden" aria-label={`Doná para ${pet.name}`}>
      <p className="bg-ink px-5 py-2.5 text-sm font-semibold text-paper">
        <span aria-hidden="true">🧪</span> Pago simulado: no se cobra nada
      </p>
      {/* Outside the live region, so opening the list isn't read aloud as progress. */}
      <ShelterPicker shelter={pet.shelters} />
      <div className="p-5" aria-live="polite">
        {result ? (
          <>
            {result.outcome === 'feeding'
              ? <Progress status={status} name={pet.name} />
              : <Fund pet={pet} adopted={adopted} amount={amount} />}
            {!inProgress && <button className="btn btn-ghost mt-5 w-full" onClick={() => setResult(null)}>Donar otra vez</button>}
          </>
        ) : (
          <form onSubmit={(e) => void donate(e)} className="grid gap-4">
            <div>
              <h2 className="text-2xl leading-tight font-extrabold">{full ? 'Ayudá al refugio' : `Dale de comer a ${pet.name}`}</h2>
              <p className="mt-1 text-muted">
                {adopted ? `${pet.name} ya tiene casa. Tu donación ayuda a los demás de ${pet.shelters.name}.`
                  : full ? `${pet.name} ya comió suficiente por hoy. Tu donación va a ${pet.shelters.name}.`
                    : 'Con cada donación cae una porción en su plato.'}
              </p>
            </div>
            {!adopted && <Portions used={Math.min(used, pet.daily_portions)} total={pet.daily_portions} />}

            <fieldset>
              <legend className="label">¿Cuánto querés donar?</legend>
              <div className="grid grid-cols-3 gap-2">
                {AMOUNTS.map((a) => (
                  <label key={a}
                    className="grid min-h-12 cursor-pointer place-items-center rounded-xl border-2 border-line font-semibold has-checked:border-ink has-checked:bg-feed/25 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf">
                    <input type="radio" name="amount" className="sr-only" checked={amount === a} onChange={() => setAmount(a)} />
                    {money(a)}
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label className="label" htmlFor="donor">Tu nombre <span className="font-normal text-muted">(opcional)</span></label>
              <input id="donor" aria-describedby="donor-hint" className="field" maxLength={40} autoComplete="given-name" placeholder="Anónimo"
                value={donor} onChange={(e) => setDonor(e.target.value)} />
              <p id="donor-hint" className="mt-2 text-sm text-muted">
                No hace falta tener cuenta. Poné tu nombre para que aparezca en la página, o dejalo vacío y doná como anónimo.
              </p>
            </div>

            {failed && <p role="alert" className="font-semibold text-alert">No pudimos registrar la donación. Probá de nuevo.</p>}
            <button className="btn btn-feed min-h-14! w-full text-lg" disabled={sending}>
              {sending ? 'Enviando…' : full ? `Doná ${money(amount)} al refugio` : `Dale de comer · ${money(amount)}`}
            </button>
          </form>
        )}
      </div>
    </section>
  )
}

function Progress({ status, name }: { status: Feeding['status']; name: string }) {
  const { step, title, detail } = feedingStep(status, name)
  return (
    <div className="text-center">
      <Bowl fill={[0, 0, 0.45, 1][step]} pouring={status === 'dispensing'}
        className={`mx-auto mt-6 w-44 ${status === 'failed' ? 'opacity-40' : ''}`} />
      <h2 className={`mt-4 text-2xl leading-tight font-extrabold ${status === 'failed' ? 'text-alert' : ''}`}>{title}</h2>
      <p className="mt-1 text-muted">{detail}</p>
      {step > 0 && (
        <ol className="mt-5 grid grid-cols-3 gap-2 text-sm font-semibold">
          {STEPS.map((label, i) => (
            <li key={label} aria-current={i + 1 === step ? 'step' : undefined} className={i < step ? '' : 'text-muted'}>
              <span className={`mb-1.5 block h-2.5 rounded-full transition-colors duration-500 ${i < step ? 'bg-feed' : 'bg-line'} ${i + 1 === step && step < 3 ? 'pl-live' : ''}`} />
              {label}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function Fund({ pet, adopted, amount }: { pet: PetWithShelter; adopted: boolean; amount: number }) {
  return (
    <div className="text-center">
      <p className="text-6xl" aria-hidden="true">💚</p>
      <h2 className="mt-3 text-2xl leading-tight font-extrabold">{adopted ? `${pet.name} ya tiene casa` : `${pet.name} ya comió suficiente por hoy`}</h2>
      <p className="mt-1 text-muted">Tu donación simulada de {money(amount)} va para {pet.shelters.name}, que cuida a todos los demás.</p>
    </div>
  )
}
