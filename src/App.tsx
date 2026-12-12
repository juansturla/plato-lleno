import { SessionContext, signOut, useLoadSession } from './lib/session'
import { useRoute } from './lib/useRoute'
import Gallery from './features/public/Gallery'
import PetPage from './features/public/PetPage'
import ShelterPage from './features/public/ShelterPage'
import Login from './features/adopter/Login'
import NewPassword from './features/adopter/NewPassword'
import { Privacy, Terms } from './features/legal/LegalPages'
import Thanks from './features/public/Thanks'
import { useFinishOneClick } from './features/adopter/OneClick'
import { useFinishMerge } from './features/adopter/useFinishMerge'
import MyApplications from './features/adopter/MyApplications'
import Celebration from './features/celebration/Celebration'
import ImpactPage from './features/impact/ImpactPage'
import ShelterDashboard from './features/shelter/ShelterDashboard'
import AdminPage from './features/admin/AdminPage'

export default function App() {
  const session = useLoadSession()
  useFinishOneClick(session)
  useFinishMerge(session)
  const route = useRoute()
  const { profiles, signedIn, anonymous, admin } = session
  return (
    <SessionContext value={session}>
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <a href="#/" className="text-xl font-extrabold">🐾 Plato Lleno</a>
        <nav className="flex flex-wrap items-center gap-2 text-sm">
          <a className="chip" href="#/impacto">Impacto</a>
          <a className="chip" href={profiles.adopter ? '#/me' : '#/'}>
            {profiles.adopter ? 'Mis solicitudes' : 'Quiero adoptar'}
          </a>
          <a className="chip" href={profiles.shelter ? '#/shelter' : '#/login/shelter'}>
            {profiles.shelter ? 'Mi refugio' : 'Soy refugio'}
          </a>
          {admin !== 'none' && <a className="chip" href="#/admin">Admin</a>}
          {signedIn && !anonymous && <button className="chip cursor-pointer" onClick={() => void signOut()}>Salir</button>}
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
        {route.page === 'admin' && <AdminPage />}
        {route.page === 'password' && <NewPassword />}
        {route.page === 'privacidad' && <Privacy />}
        {route.page === 'terminos' && <Terms />}
        {route.page === 'gracias' && <Thanks />}
      </main>
      <Celebration route={route} />
      <footer className="mx-auto max-w-5xl px-4 pb-8 text-sm text-muted">
        <a className="underline" href="https://github.com/juansturla/plato-lleno">Código en GitHub</a>
        {' · '}
        <a className="underline" href="/pets/CREDITS.md">Créditos de las fotos</a>
        {' · '}
        <a className="underline" href="#/privacidad">Privacidad</a>
        {' · '}
        <a className="underline" href="#/terminos">Términos</a>
      </footer>
    </SessionContext>
  )
}
