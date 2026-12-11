import { useState } from 'react'
import type { Feeding, Pet, PetWithShelter } from '../../lib/types'
import { feedingSentence, statusLabel, timeAgo } from './logic'
import './public.css'

const EMOJI = { dog: '🐶', cat: '🐱', other: '🐾' }
const TINT = { dog: 'bg-[#ffe3ad]', cat: 'bg-[#cfe8dc]', other: 'bg-[#e3e8d0]' }

export function PetPhoto({ pet, className = '', emojiSize = 'text-7xl', alt = '' }: {
  pet: Pet; className?: string; emojiSize?: string; alt?: string
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
  if (pet.photo_url && pet.photo_url !== brokenUrl) {
    return <img src={pet.photo_url} alt={alt} loading="lazy" onError={() => setBrokenUrl(pet.photo_url)}
      className={`bg-line object-cover ${className}`} />
  }
  return (
    <div className={`grid place-items-center ${TINT[pet.species]} ${emojiSize} ${className}`}
      {...(alt ? { role: 'img', 'aria-label': `${pet.name}, todavía sin foto` } : { 'aria-hidden': true })}>
      {EMOJI[pet.species]}
    </div>
  )
}

const BADGE = { available: 'bg-white text-ink', in_process: 'bg-feed text-ink', in_treatment: 'bg-ink text-white', adopted: 'bg-leaf text-white' }

export function StatusBadge({ pet }: { pet: Pet }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold whitespace-nowrap ${BADGE[pet.status]}`}>
      <span aria-hidden="true">{{ available: '💚', in_process: '💬', in_treatment: '🩹', adopted: '🏡' }[pet.status]}</span>
      {statusLabel(pet)}
    </span>
  )
}

/** One mark per portion of the day. */
export function Portions({ used, total }: { used: number; total: number }) {
  if (total === 0) return null
  return (
    <div>
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full transition-colors duration-700 ${i < used ? 'bg-feed' : 'bg-line'}`} />
        ))}
      </div>
      <p className="mt-1.5 text-sm text-muted">Hoy: {used} de {total} {total === 1 ? 'porción' : 'porciones'}</p>
    </div>
  )
}

export function FeedingText({ feeding, petName, now }: { feeding: Feeding; petName: string; now: Date }) {
  return (
    <p className="min-w-0 leading-snug break-words">
      <b>{feeding.donor_name}</b> {feedingSentence(feeding.status)} <b>{petName}</b>{' '}
      <span className="text-sm whitespace-nowrap opacity-75">· {timeAgo(feeding.created_at, now)}</span>
    </p>
  )
}

export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="card mt-6 grid justify-items-center gap-3 p-8 text-center">
      <p className="text-lg font-semibold">No pudimos cargar {what}.</p>
      <p className="text-muted">Fijate si tenés internet y probá otra vez.</p>
      <button className="btn" onClick={onRetry}>Reintentar</button>
    </div>
  )
}

/** The whole card is a link: don't put links inside. */
export function PetCard({ pet, used, serving: feeding }: { pet: PetWithShelter; used: number; serving: boolean }) {
  const serving = feeding && pet.shelters.has_feeder
  return (
    <a href={`#/pet/${pet.id}`}
      className={`group card flex h-full flex-col overflow-hidden transition-shadow duration-300 hover:shadow-lg ${serving ? 'ring-4 ring-feed' : ''}`}>
      <div className="relative overflow-hidden">
        <PetPhoto pet={pet} alt={`Foto de ${pet.name}`}
          className="aspect-square w-full transition-transform duration-500 motion-safe:group-hover:scale-105" />
        <span className="absolute top-2 left-2"><StatusBadge pet={pet} /></span>
        {serving && (
          <span className="absolute inset-x-0 bottom-0 bg-feed py-1.5 text-center font-semibold">
            <span className="pl-live" aria-hidden="true">🥣</span> ¡Le están sirviendo!
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <div>
          <h3 className="text-xl leading-tight font-extrabold break-words sm:text-2xl">{pet.name}</h3>
          <p className="text-sm text-muted">{[pet.shelters.barrio, pet.shelters.name].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="mt-auto">
          {pet.status === 'adopted'
            ? <p className="text-sm text-muted">Ya tiene casa</p>
            : pet.shelters.has_feeder && <Portions used={used} total={pet.daily_portions} />}
        </div>
      </div>
    </a>
  )
}
