import type { PetWithShelter } from '../../lib/types'

export default function AdoptBox({ pet }: { pet: PetWithShelter }) { return <p>{pet.name}</p> }
