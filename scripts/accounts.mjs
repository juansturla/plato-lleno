// The demo accounts, shared by seed.mjs and check-access.mjs.
import { createClient } from '@supabase/supabase-js'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key, DEMO_PASSWORD: password } = process.env
if (!url || !key || !password) {
  console.error('Missing VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY or DEMO_PASSWORD. Run with --env-file=.env.local')
  process.exit(1)
}

export const anonClient = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

/** The data, or throws. */
export function must({ data, error }, what) {
  if (error) throw new Error(`${what}: ${error.message} (${error.code ?? 'no code'})`)
  return data
}

const CONFIRM_HELP = 'Turn off "Confirm email" in the Supabase dashboard (Authentication > Sign In / Providers > Email), then run this again.'

/** Signs in, creating the account the first time. `account` without a role never creates one. */
export async function signIn({ email, name, role }) {
  const client = anonClient()
  const login = await client.auth.signInWithPassword({ email, password })
  if (!login.error) return { client, userId: login.data.user.id }
  if (login.error.code === 'email_not_confirmed') throw new Error(`${email} is waiting for email confirmation. ${CONFIRM_HELP} If it still fails, delete that user first.`)
  if (login.error.code !== 'invalid_credentials') throw new Error(`sign in ${email}: ${login.error.message}`)
  if (!role) throw new Error(`${email} does not exist or its password changed. Run scripts/seed.mjs first.`)

  const { data, error } = await client.auth.signUp({ email, password, options: { data: { name, role } } })
  if (error?.code === 'user_already_exists') throw new Error(`${email} already exists with a password other than DEMO_PASSWORD.`)
  if (error?.code === 'email_address_invalid') throw new Error(`Supabase refuses to send mail to ${email}. ${CONFIRM_HELP}`)
  if (error) throw new Error(`sign up ${email}: ${error.message} (${error.code})`)
  if (!data.session) throw new Error(`Email confirmation is on, so ${email} could not sign in. ${CONFIRM_HELP}`)
  return { client, userId: data.user.id }
}
