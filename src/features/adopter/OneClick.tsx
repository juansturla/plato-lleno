import { useEffect, useState } from 'react'
import { createProfile, useSession } from '../../lib/session'
import { cameFromOAuth, loadAuthSettings, supabase } from '../../lib/supabase'
import type { Role } from '../../lib/types'
import { displayName, enabledProviders, saveOAuthRole, takeOAuthRole, type Provider } from './oauth'

const LABEL: Record<Provider, string> = { google: 'Continuar con Google', github: 'Continuar con GitHub' }

/** One-tap sign-in. The same button signs up and signs in. */
export function OneClickButtons({ role, disabled }: { role: Role; disabled: boolean }) {
  const [providers, setProviders] = useState<Provider[]>([])
  const [leaving, setLeaving] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let stale = false
    loadAuthSettings().then((s) => { if (!stale) setProviders(enabledProviders(s)) }, () => { /* email still works */ })
    return () => { stale = true }
  }, [])

  async function enter(provider: Provider) {
    setLeaving(true)
    setFailed(false)
    saveOAuthRole(role)
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/` } })
    if (error) { takeOAuthRole(); setLeaving(false); setFailed(true) }
  }

  if (providers.length === 0) return null
  return (
    <div className="mb-5 grid gap-3">
      {providers.map((p) => (
        <button key={p} type="button" className={`btn min-h-12! w-full ${p === 'github' ? 'bg-ink!' : 'btn-ghost'}`}
          disabled={disabled || leaving} onClick={() => void enter(p)}>
          {p === 'google' && <GoogleLogo />}
          {LABEL[p]}
        </button>
      ))}
      {failed && <p role="alert" className="font-semibold text-alert">No pudimos abrir esa página. Probá con tu correo.</p>}
      <p className="flex items-center gap-3 text-sm text-muted">
        <span className="h-px flex-1 bg-line" />o con tu correo<span className="h-px flex-1 bg-line" />
      </p>
    </div>
  )
}

/** Back from Google or GitHub: adds the profile for the side they chose, then lets the sign-in page send them on. */
export function useFinishOneClick({ loading, signedIn, profiles, reload }: ReturnType<typeof useSession>) {
  useEffect(() => {
    if (!cameFromOAuth || loading || !signedIn) return
    const role = takeOAuthRole()
    if (!role) return
    void (async () => {
      if (!profiles[role]) {
        const { data } = await supabase.auth.getUser()
        await createProfile(role, displayName(data.user?.user_metadata, data.user?.email))
        await reload()
      }
      // If that failed, this page asks for the name instead.
      window.location.replace(`#/login/${role}`)
    })()
  }, [loading, signedIn, profiles, reload])
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
      <path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-7.9-6.2a24 24 0 0 0 0 21.6l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
    </svg>
  )
}
