import { ars } from './text'

export type DonationStatus = 'pending' | 'approved' | 'failed' | 'refunded' | 'charged_back'
export type Purpose = 'food' | 'general'

/** my_payments(): the shelter's Mercado Pago account, its fee and what went to the site. */
export type MyPayments = {
  connected: boolean; broken: boolean; fee_percent: number | null; suggested_percent: number; received_30d: number
  months: { month: string; received: number; fees: number }[]
}

export const DONATION_STATUS: Record<DonationStatus, string> = {
  pending: 'Esperando el pago', approved: 'Pagada', failed: 'No se pagó', refunded: 'Devuelta', charged_back: 'Desconocida por el banco',
}
export const PURPOSE: Record<Purpose, string> = { food: 'Comida', general: 'Lo que el refugio necesite' }

const RESULTS: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: 'Listo: ya podés recibir donaciones por Mercado Pago.' },
  in_use: { ok: false, text: 'Esa cuenta de Mercado Pago ya está conectada a otro refugio.' },
  failed: { ok: false, text: 'No pudimos conectar Mercado Pago. Probá de nuevo.' },
  cancelled: { ok: false, text: 'No se conectó Mercado Pago.' },
  disconnected: { ok: true, text: 'Desconectaste Mercado Pago. Ya no se ofrecen donaciones en tu página.' },
}

/** mp-connect comes back to #/shelter?mp=<result>. */
export function mpResultFrom(hash: string) {
  const result = new URLSearchParams(hash.split('?')[1] ?? '').get('mp')
  return (result && RESULTS[result]) || null
}

/** none: never connected (or disconnected); broken: Mercado Pago stopped answering for the account, reconnect. */
export function mpStatus(p: MyPayments): 'none' | 'ok' | 'broken' {
  if (!p.connected) return 'none'
  return p.broken ? 'broken' : 'ok'
}

const rate = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 })
export const percent = (value: number) => `${rate.format(value)}%`

/** The suggested rate, when it differs from the shelter's. Nothing changes until the shelter accepts. */
export function feeSuggestion(current: number, suggested: number, received30d: number): string | null {
  if (Number(current) === Number(suggested)) return null
  return `Por lo que recibiste en los últimos 30 días (${ars(received30d)}), te sugerimos aportar el ${percent(suggested)}.`
}
