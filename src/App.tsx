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
  const { profile } = session
  return (
    <SessionContext value={session}>
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <a href="#/" className="text-xl font-extrabold">🐾 Plato Lleno</a>
        <nav className="flex flex-wrap items-center gap-2 text-sm">
          <a className="chip" href="#/impacto">Impacto</a>
          {profile ? (
            <>
              <a className="chip" href={profile.role === 'shelter' ? '#/shelter' : '#/me'}>
                {profile.role === 'shelter' ? 'Mi refugio' : 'Mis solicitudes'}
              </a>
              <button className="chip cursor-pointer" onClick={() => void signOut()}>Salir</button>
            </>
          ) : (
            <>
              <a className="chip" href="#/login/adopter">Quiero adoptar</a>
              <a className="chip" href="#/login/shelter">Soy refugio</a>
            </>
          )}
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
