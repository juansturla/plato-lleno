import { useCallback, useEffect, useRef, useState } from 'react'
import type { Route } from '../../lib/route'
import { PetPhoto } from '../public/parts'
import { startFireworks } from './fireworks'
import { useAdoptions, type Adoption } from './useAdoptions'
import './celebration.css'

const SHOW_MS = 7000
const LEAVE_MS = 350

export default function Celebration({ route }: { route: Route }) {
  const { current, finish } = useAdoptions(route)
  const onDone = useCallback(() => { if (current) finish(current) }, [current, finish])
  return (
    <>
      {/* Always in the page: a live region only speaks when its content changes. */}
      <p role="status" className="sr-only">{current && `¡${current.pet.name} tiene casa! ${goodbye(current)}`}</p>
      {current && <Party key={current.pet.id} adoption={current} onDone={onDone} />}
    </>
  )
}

const goodbye = ({ shelter }: Adoption) =>
  shelter ? `Hoy deja ${shelter.name} y se va con su familia.` : 'Hoy se va con su familia.'

function Party({ adoption, onDone }: { adoption: Adoption; onDone: () => void }) {
  const { pet } = adoption
  const overlay = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [held, setHeld] = useState(false) // keyboard focus is inside: don't take it away
  const [leaving, setLeaving] = useState(false)

  // A popover sits above an open <dialog> (the shelter's confirmation) and doesn't take the focus.
  useEffect(() => { overlay.current?.showPopover?.() }, [])

  useEffect(() => {
    if (!canvas.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    return startFireworks(canvas.current)
  }, [])

  useEffect(() => {
    if (held || leaving) return
    const timer = setTimeout(() => setLeaving(true), SHOW_MS)
    return () => clearTimeout(timer)
  }, [held, leaving])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(onDone, LEAVE_MS)
    return () => clearTimeout(timer)
  }, [leaving, onDone])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLeaving(true) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div ref={overlay} popover="manual" className={`cel ${leaving ? 'cel-leaving' : ''}`} onClick={() => setLeaving(true)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <canvas ref={canvas} aria-hidden="true" className="cel-sky" />
      <div className="cel-scene">
        <div className="cel-house">
          <svg aria-hidden="true" viewBox="0 0 120 44" className="cel-roof">
            <path d="M86 4h13v30H86z" fill="var(--color-leaf)" />
            <path d="M60 5 115 41H5Z" fill="var(--color-feed)" stroke="var(--color-feed)" strokeWidth="6" strokeLinejoin="round" />
          </svg>
          <span aria-hidden="true" className="cel-smoke"><i>♥</i><i>♥</i><i>♥</i></span>
          <PetPhoto pet={pet} alt={`Foto de ${pet.name}`} emojiSize="text-8xl" className="cel-photo" />
        </div>
        <div className="cel-words">
          <p className="cel-title">¡{pet.name} tiene casa!</p>
          <p className="cel-goodbye">{goodbye(adoption)}</p>
          <a href={`#/pet/${pet.id}`} className="btn btn-feed cel-link">Ver a {pet.name}</a>
        </div>
      </div>
      <button type="button" className="cel-close" aria-label="Cerrar festejo" onClick={() => setLeaving(true)}>✕</button>
    </div>
  )
}
