// Delivers the email notices waiting in the database's outbox. The database's cron job calls it every minute with
// the shared secret (x-notify-secret); the same secret lets it read and mark the outbox. It holds no secret key.
//
// Environment: NOTIFY_SECRET, SITE_URL, and a sender: RESEND_API_KEY + EMAIL_FROM in production, MAILPIT_URL locally.
// SUPABASE_URL and SUPABASE_ANON_KEY come from the platform.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { render, type Mail } from '../_shared/emails.ts'

const env = (name: string) => Deno.env.get(name) ?? ''

async function send(to: string, mail: Mail) {
  const from = env('EMAIL_FROM') || 'Plato Lleno <avisos@platolleno.local>'
  const resend = env('RESEND_API_KEY')
  const response = resend
    ? await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${resend}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject: mail.subject, text: mail.text }),
      })
    : env('MAILPIT_URL')
      ? await fetch(`${env('MAILPIT_URL')}/api/v1/send`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ From: { Email: from.replace(/^.*<|>$/g, ''), Name: 'Plato Lleno' }, To: [{ Email: to }], Subject: mail.subject, Text: mail.text }),
        })
      : null
  if (!response) throw new Error('no email sender configured')
  if (!response.ok) throw new Error(`sender answered ${response.status}: ${(await response.text()).slice(0, 200)}`)
}

Deno.serve(async (request) => {
  const secret = env('NOTIFY_SECRET')
  if (!secret || request.headers.get('x-notify-secret') !== secret) return new Response('forbidden', { status: 403 })

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { auth: { persistSession: false } })
  const { data, error } = await db.rpc('claim_outbox', { p_secret: secret, p_limit: 20 })
  if (error) return new Response(error.message, { status: 500 })

  let sent = 0
  for (const notice of (data ?? []) as { id: number; kind: string; to_email: string; data: Record<string, unknown> }[]) {
    let failure: string | null = null
    try {
      await send(notice.to_email, render(notice.kind, notice.data, env('SITE_URL')))
      sent++
    } catch (e) {
      failure = e instanceof Error ? e.message : String(e)
    }
    await db.rpc('finish_outbox', { p_secret: secret, p_id: notice.id, p_error: failure })
  }
  return Response.json({ claimed: data?.length ?? 0, sent })
})
