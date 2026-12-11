import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { AdoptionRequest, Pet, RequestStatus } from '../../lib/types'
import { sortRequests } from './requests'
import { REQUEST_STATUS, ago } from './text'
import { Confirm } from './ui'

export type InboxRequest = AdoptionRequest & { pets: Pick<Pet, 'id' | 'name' | 'photo_url' | 'status'> }

const statusColor: Record<RequestStatus, string> = {
  pending: 'border-feed bg-feed/20', accepted: 'border-leaf/30 bg-leaf/10 text-leaf', rejected: 'bg-paper text-muted', withdrawn: 'bg-paper text-muted',
}

export default function Inbox({ requests, reload }: { requests: InboxRequest[]; reload: () => Promise<void> }) {
  const [asking, setAsking] = useState<{ request: InboxRequest; accept: boolean | 'spam' } | null>(null)

  async function decide(request: InboxRequest, accept: boolean | 'spam') {
    const { error } = accept === 'spam'
      ? await supabase.rpc('mark_spam', { p_request_id: request.id })
      : await supabase.rpc('decide_adoption', { p_request_id: request.id, p_accept: accept })
    void reload() // also after an error: it usually means the list was out of date
    if (error) throw error
  }

  if (requests.length === 0)
    return <p className="card p-8 text-center text-muted">Todavía no hay solicitudes. Cuando alguien quiera adoptar, aparece acá al instante.</p>

  return (
    <section aria-label="Solicitudes de adopción">
      <ul className="grid items-start gap-3 sm:grid-cols-2">
        {sortRequests(requests).map((r) => (
          <li key={r.id} className={`card p-4 ${r.status === 'pending' ? 'border-feed' : ''}`}>
            <div className="flex items-start gap-3">
              {r.pets.photo_url
                ? <img src={r.pets.photo_url} alt="" className="size-14 shrink-0 rounded-xl bg-paper object-cover" />
                : <div aria-hidden className="grid size-14 shrink-0 place-items-center rounded-xl bg-paper text-2xl">🐾</div>}
              <div className="min-w-0 flex-1">
                <h2 className="font-bold wrap-anywhere">{r.applicant_name}</h2>
                <p className="text-sm text-muted wrap-anywhere">quiere adoptar a <a className="font-semibold text-leaf underline" href={`#/pet/${r.pets.id}`}>{r.pets.name}</a></p>
                <p className="text-sm text-muted">{ago(r.created_at)}</p>
              </div>
              <span className={`chip shrink-0 ${statusColor[r.status]}`}>{REQUEST_STATUS[r.status]}</span>
            </div>
            <dl className="mt-3 space-y-2 text-sm wrap-anywhere">
              <div><dt className="font-semibold">Teléfono</dt><dd><a className="inline-flex min-h-11 items-center text-leaf underline" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>{r.phone}</a></dd></div>
              {r.housing && <div><dt className="font-semibold">Vivienda</dt><dd>{r.housing}</dd></div>}
              {r.message && <div><dt className="font-semibold">Mensaje</dt><dd className="whitespace-pre-line">{r.message}</dd></div>}
            </dl>
            {r.status === 'pending' && (
              <div className="mt-4 flex gap-2">
                <button type="button" className="btn flex-1 px-3" onClick={() => setAsking({ request: r, accept: true })}>Aceptar</button>
                <button type="button" className="btn btn-ghost flex-1 px-3" onClick={() => setAsking({ request: r, accept: false })}>Rechazar</button>
              </div>
            )}
            {r.status === 'pending' && (
              <button type="button" className="mt-2 min-h-11 cursor-pointer text-sm text-muted underline" onClick={() => setAsking({ request: r, accept: 'spam' })}>
                Es spam
              </button>
            )}
          </li>
        ))}
      </ul>

      {asking && asking.accept === 'spam' && (
        <Confirm title={`¿La solicitud de ${asking.request.applicant_name} es spam?`} action="Sí, es spam" danger
          onConfirm={() => decide(asking.request, 'spam')} onClose={() => setAsking(null)}>
          <p>La rechazamos y le avisamos al equipo de Plato Lleno, que puede bloquear ese teléfono. No se puede deshacer.</p>
        </Confirm>
      )}
      {asking && asking.accept !== 'spam' && (
        <Confirm
          title={asking.accept ? `¿${asking.request.pets.name} se va con ${asking.request.applicant_name}?` : `¿Rechazar a ${asking.request.applicant_name}?`}
          action={asking.accept ? 'Sí, aceptar' : 'Sí, rechazar'} danger={!asking.accept}
          onConfirm={() => decide(asking.request, asking.accept as boolean)} onClose={() => setAsking(null)}>
          <p>{asking.accept
            ? `${asking.request.pets.name} va a figurar como adoptado y las demás solicitudes se rechazan solas. No se puede deshacer.`
            : 'No se puede deshacer.'}</p>
        </Confirm>
      )}
    </section>
  )
}
