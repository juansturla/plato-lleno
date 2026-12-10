import type { Donation, Feeding, FeedingStatus } from '../../lib/types'
import { FEEDING_STATUS, ago, ars } from './text'

export type PetDonation = Donation & { pets: { name: string } }
export type PetFeeding = Feeding & { pets: { name: string } }

const statusColor: Record<FeedingStatus, string> = {
  pending: 'bg-paper text-muted', dispensing: 'border-feed bg-feed/20',
  done: 'border-leaf/30 bg-leaf/10 text-leaf', failed: 'border-alert/30 bg-alert/5 text-alert',
}
const row = 'flex items-center justify-between gap-3 px-4 py-3'
const empty = 'px-4 py-6 text-center text-muted'

export default function Activity({ donations, feedings, fund }: { donations: PetDonation[]; feedings: PetFeeding[]; fund: number }) {
  return (
    <div className="space-y-4">
      <div className="card bg-ink p-5 text-white">
        <h2 className="text-sm font-semibold">Fondo del refugio</h2>
        <p className="text-4xl font-extrabold tabular-nums" aria-live="polite">{ars(fund)}</p>
        <p className="mt-1 text-sm text-white/80">Lo que se donó cuando el plato ya estaba lleno.</p>
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <section className="card" aria-labelledby="donations-title">
          <h2 id="donations-title" className="border-b border-line px-4 py-3 font-bold">Últimas donaciones</h2>
          {donations.length === 0 ? <p className={empty}>Todavía no hay donaciones.</p> : (
            <ul className="divide-y divide-line">
              {donations.map((d) => (
                <li key={d.id} className={row}>
                  <div className="min-w-0">
                    <p className="wrap-anywhere"><strong>{d.donor_name}</strong> {d.outcome === 'feeding' ? 'le dio de comer a' : 'sumó al fondo por'} {d.pets.name}</p>
                    <p className="text-sm text-muted">{d.outcome === 'feeding' ? 'Plato de comida' : 'Al fondo'} · {ago(d.created_at)}</p>
                  </div>
                  <strong className="shrink-0 tabular-nums">{ars(d.amount)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card" aria-labelledby="feedings-title">
          <h2 id="feedings-title" className="border-b border-line px-4 py-3 font-bold">Últimos platos</h2>
          {feedings.length === 0 ? <p className={empty}>Todavía no se sirvió ningún plato.</p> : (
            <ul className="divide-y divide-line">
              {feedings.map((f) => (
                <li key={f.id} className={row}>
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">{f.pets.name}</p>
                    <p className="text-sm text-muted wrap-anywhere">de {f.donor_name} · {ago(f.created_at)}</p>
                  </div>
                  <span className={`chip shrink-0 ${statusColor[f.status]}`}>{FEEDING_STATUS[f.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
