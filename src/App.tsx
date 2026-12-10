import { SessionContext, signOut, useLoadSession } from './lib/session'
import { useRoute } from './lib/useRoute'
import Gallery from './features/public/Gallery'
import PetPage from './features/public/PetPage'
import ShelterPage from './features/public/ShelterPage'
import Login from './features/adopter/Login'
import { useFinishOneClick } from './features/adopter/OneClick'
import MyApplications from './features/adopter/MyApplications'
import Celebration from './features/celebration/Celebration'
import ImpactPage from './features/impact/ImpactPage'
import ShelterDashboard from './features/shelter/ShelterDashboard'

const VOTE_URL = 'https://supabase.com/builderday/city/rosario/p/plato-lleno'

export default function App() {
  const session = useLoadSession()
  useFinishOneClick(session)
  const route = useRoute()
  const { profiles, signedIn } = session
  return (
    <SessionContext value={session}>
      <aside aria-label="Votación" className="bg-ink text-paper">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2">
          <p className="min-w-0 flex-1 text-sm leading-snug">
            Proyecto creado en el <b>hackathon de Supabase</b>, Builder Day Rosario
          </p>
          <a href={VOTE_URL} target="_blank" rel="noopener" className="btn btn-feed shrink-0 focus-visible:outline-feed">
            🗳️ Votanos<span className="sr-only"> (abre en otra pestaña)</span>
          </a>
        </div>
      </aside>
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <a href="#/" className="text-xl font-extrabold">🐾 Plato Lleno</a>
        <nav className="flex flex-wrap items-center gap-2 text-sm">
          <a className="chip" href="#/impacto">Impacto</a>
          <a className="chip" href={profiles.adopter ? '#/me' : '#/login/adopter'}>
            {profiles.adopter ? 'Mis solicitudes' : 'Quiero adoptar'}
          </a>
          <a className="chip" href={profiles.shelter ? '#/shelter' : '#/login/shelter'}>
            {profiles.shelter ? 'Mi refugio' : 'Soy refugio'}
          </a>
          {signedIn && <button className="chip cursor-pointer" onClick={() => void signOut()}>Salir</button>}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16">
        {route.page === 'gallery' && <Gallery />}
        {route.page === 'pet' && <PetPage key={route.id} id={route.id} />}
        {route.page === 'refugio' && <ShelterPage key={route.id} id={route.id} />}
        {route.page === 'login' && <Login key={route.role} role={route.role} />}
        {route.page === 'impacto' && <ImpactPage />}
        {route.page === 'me' && <MyApplications />}
        {route.page === 'shelter' && <ShelterDashboard />}
      </main>
      <Celebration route={route} />
      <footer className="mx-auto max-w-5xl px-4 pb-8 text-sm text-muted">
        <a className="underline" href="https://github.com/juansturla/plato-lleno">Código en GitHub</a>
        {' · '}
        <a className="underline" href="/pets/CREDITS.md">Créditos de las fotos</a>
        {' · '}Los refugios y los pagos son de demostración.
      </footer>
    </SessionContext>
  )
}
