import type { Shelter } from '../../lib/types'
import { telHref } from './adoption'

/** How to reach the shelter once it accepts. */
export default function ShelterContact({ shelter }: { shelter: Pick<Shelter, 'name' | 'phone'> }) {
  if (!shelter.phone) return <p className="mt-3 font-semibold">{shelter.name} se va a comunicar con vos.</p>
  return (
    <>
      <p className="mt-3">Llamá a {shelter.name} para coordinar el encuentro:</p>
      <a className="btn mt-2 w-full" href={telHref(shelter.phone)}>📞 {shelter.phone}</a>
    </>
  )
}
