import type { PetWithShelter } from '../../lib/types'
import { telHref } from '../adopter/adoption'

/** Stands in for the donation form until real payments are live. */
export default function DonationsSoon({ pet }: { pet: PetWithShelter }) {
  const { shelters: shelter } = pet
  return (
    <section className="card p-5" aria-label={`Ayudar a ${shelter.name}`}>
      <p className="text-4xl" aria-hidden="true">🥣</p>
      <h2 className="mt-2 text-xl font-extrabold">Muy pronto vas a poder donar</h2>
      <p className="mt-1 text-muted">
        Las donaciones van a ir directo a {shelter.name}, donde vive {pet.name}, para la comida y lo que necesiten sus animales.
      </p>
      {shelter.phone && (
        <p className="mt-3">
          Mientras tanto, podés ayudar hablando con el refugio:{' '}
          <a className="font-semibold text-leaf underline" href={telHref(shelter.phone)}>{shelter.phone}</a>
        </p>
      )}
    </section>
  )
}
