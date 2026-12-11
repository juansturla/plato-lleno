import { supabase } from '../../lib/supabase'
import { useLive } from '../../lib/useLive'
import { money } from '../public/logic'
import { PET_STATUS } from '../shelter/text'
import { SHELTER_STATUS } from './admin'
import type { PetStatus, ShelterStatus } from '../../lib/types'

type Stats = {
  shelters: Record<ShelterStatus, number>; pets: Record<PetStatus, number>
  waiting_over_48h: number; approved_without_pets: number; open_reports: number
  weeks: { week: string; applications: number; adoptions: number }[]
  months: { month: string; donated: number }[]
}

const SHELTER_ORDER: ShelterStatus[] = ['pending', 'approved', 'rejected', 'suspended']
const PET_ORDER: PetStatus[] = ['available', 'in_process', 'in_treatment', 'adopted']

const weekFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function Summary() {
  const { data, error } = useLive('admin-stats', ['shelters', 'reports', 'pets', 'adoption_requests'], async () => {
    const { data, error } = await supabase.rpc('admin_stats')
    if (error) throw error
    return data as Stats
  })
  if (error) return <p role="alert" className="text-alert">No pudimos cargar el resumen.</p>
  if (!data) return <p role="status" className="text-muted">Cargando…</p>

  return (
    <div className="space-y-6">
      <section aria-label="Para atender">
        <h2 className="text-xl font-extrabold">Para atender</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile label="refugios por revisar" value={data.shelters.pending} />
          <Tile label="esperan hace más de 48 h" value={data.waiting_over_48h} alert={data.waiting_over_48h > 0} />
          <Tile label="reportes abiertos" value={data.open_reports} alert={data.open_reports > 0} />
          <Tile label="aprobados sin mascotas" value={data.approved_without_pets} />
        </dl>
      </section>

      <section aria-label="Refugios y mascotas" className="grid gap-4 md:grid-cols-2">
        <Counts title="Refugios" rows={SHELTER_ORDER.map((k) => [SHELTER_STATUS[k], data.shelters[k] ?? 0])} />
        <Counts title="Mascotas publicadas" rows={PET_ORDER.map((k) => [PET_STATUS[k], data.pets[k] ?? 0])} />
      </section>

      <section aria-label="Por semana" className="card overflow-x-auto p-4">
        <h2 className="text-xl font-extrabold">Por semana</h2>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-sm text-muted"><tr><th className="py-1 font-semibold">Semana del</th><th className="py-1 text-right font-semibold">Solicitudes</th><th className="py-1 text-right font-semibold">Adopciones</th></tr></thead>
          <tbody className="divide-y divide-line">
            {[...data.weeks].reverse().map((w) => (
              <tr key={w.week}><td className="py-1.5">{weekFormat.format(new Date(w.week))}</td><td className="py-1.5 text-right">{w.applications}</td><td className="py-1.5 text-right">{w.adoptions}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-label="Donaciones por mes" className="card overflow-x-auto p-4">
        <h2 className="text-xl font-extrabold">Donaciones por mes</h2>
        <p className="text-sm text-muted">Los aportes para mantener el sitio aparecen acá cuando estén los pagos reales.</p>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-sm text-muted"><tr><th className="py-1 font-semibold">Mes</th><th className="py-1 text-right font-semibold">Donado</th></tr></thead>
          <tbody className="divide-y divide-line">
            {[...data.months].reverse().map((m) => (
              <tr key={m.month}><td className="py-1.5 first-letter:uppercase">{monthFormat.format(new Date(m.month))}</td><td className="py-1.5 text-right">{money(m.donated)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function Tile({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className={`card flex flex-col-reverse p-4 ${alert ? 'border-alert' : ''}`}>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-3xl font-extrabold tabular-nums">{value}</dd>
    </div>
  )
}

function Counts({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <div className="card p-4">
      <h2 className="text-xl font-extrabold">{title}</h2>
      <dl className="mt-2 divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between py-1.5"><dt>{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>
        ))}
      </dl>
    </div>
  )
}
