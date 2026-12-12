import type { Donation, Feeding, FeedingStatus } from '../../lib/types'
import { DONATION_STATUS, PURPOSE, type MyPayments } from './payments'
import MercadoPago from './MercadoPago'
import { FEEDING_STATUS, ago, ars } from './text'

export type PetDonation = Donation & { pets: { name: string } | null }
export type PetFeeding = Feeding & { pets: { name: string } }

const statusColor: Record<FeedingStatus, string> = {
  pending: 'bg-paper text-muted', dispensing: 'border-feed bg-feed/20',
  done: 'border-leaf/30 bg-leaf/10 text-leaf', failed: 'border-alert/30 bg-alert/5 text-alert',
}
const row = 'flex items-center justify-between gap-3 px-4 py-3'
const empty = 'px-4 py-6 text-center text-muted'

export default function Activity({ donations, feedings, payments, hasFeeder, reload }: {
  donations: PetDonation[]; feedings: PetFeeding[]; payments: MyPayments; hasFeeder: boolean; reload: () => Promise<void>
}) {
  return (
    <div className="space-y-4">
      <MercadoPago payments={payments} reload={reload} />
      <div className={`grid items-start gap-4 ${hasFeeder ? 'sm:grid-cols-2' : ''}`}>
        <section className="card" aria-labelledby="donations-title">
          <h2 id="donations-title" className="border-b border-line px-4 py-3 font-bold">Últimas donaciones</h2>
          {donations.length === 0 ? <p className={empty}>Todavía no hay donaciones.</p> : (
            <ul className="divide-y divide-line">
              {donations.map((d) => (
                <li key={d.id} className={row}>
                  <div className="min-w-0">
                    <p className="wrap-anywhere"><strong>{d.donor_name}</strong>{d.pets ? ` para ${d.pets.name}` : ''}</p>
                    <p className="text-sm text-muted">{PURPOSE[d.purpose]} · {ago(d.created_at)}{d.status !== 'approved' && ` · ${DONATION_STATUS[d.status]}`}</p>
                  </div>
                  <strong className={`shrink-0 tabular-nums ${d.status === 'approved' ? '' : 'text-muted line-through'}`}>{ars(d.amount)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
        {hasFeeder && (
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
        )}
      </div>
    </div>
  )
}
