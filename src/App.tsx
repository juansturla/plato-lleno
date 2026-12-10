import { SessionContext, signOut, useLoadSession } from './lib/session'
import { useRoute } from './lib/useRoute'
import Gallery from './features/public/Gallery'
import PetPage from './features/public/PetPage'
import Login from './features/adopter/Login'
import MyApplications from './features/adopter/MyApplications'
import ImpactPage from './features/impact/ImpactPage'
import ShelterDashboard from './features/shelter/ShelterDashboard'

export default function App() {
  const session = useLoadSession()
  const route = useRoute()
  const { profiles, signedIn } = session
  return (
    <SessionContext value={session}>
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <a href="#/" className="text-xl font-extrabold">🐾 Plato Lleno</a>
        <nav className="flex flex-wrap items-center gap-2 text-sm">
          <a className="chip" href="#/impacto">Impacto</a>
          {(profiles.adopter || !profiles.shelter) && (
            <a className="chip" href={profiles.adopter ? '#/me' : '#/login/adopter'}>
              {profiles.adopter ? 'Mis solicitudes' : 'Quiero adoptar'}
            </a>
          )}
          {(profiles.shelter || !profiles.adopter) && (
            <a className="chip" href={profiles.shelter ? '#/shelter' : '#/login/shelter'}>
              {profiles.shelter ? 'Mi refugio' : 'Soy refugio'}
            </a>
          )}
          {signedIn && <button className="chip cursor-pointer" onClick={() => void signOut()}>Salir</button>}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16">
        {route.page === 'gallery' && <Gallery />}
        {route.page === 'pet' && <PetPage key={route.id} id={route.id} />}
        {route.page === 'login' && <Login key={route.role} role={route.role} />}
        {route.page === 'impacto' && <ImpactPage />}
        {route.page === 'me' && <MyApplications />}
        {route.page === 'shelter' && <ShelterDashboard />}
      </main>
    </SessionContext>
  )
}
