// Simulated feeder: does what the ESP32 does, in case the hardware fails.
// Run: node --env-file=.env.local scripts/feeder-sim.mjs
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key, FEEDER_TOKEN: token } = process.env
if (!url || !key || !token) {
  console.error('Missing VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY or FEEDER_TOKEN. Run with --env-file=.env.local')
  process.exit(1)
}

const POLL_MS = 2000
const PORTION_MS = 2000
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const log = (...args) => console.log(new Date().toLocaleTimeString('es-AR'), ...args)
// Donor names are untrusted: keep control characters out of the terminal.
const clean = (text) => String(text).replace(/\p{Cc}/gu, '')

async function rpc(name, body) {
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  })
  const text = await res.text()
  if (!res.ok) throw Object.assign(new Error(`${name}: ${res.status} ${text}`), { status: res.status })
  return text ? JSON.parse(text) : null
}

async function complete(id) {
  for (let i = 0; i < 5; i++) {
    try {
      await rpc('complete_feeding', { p_token: token, p_feeding_id: id, p_ok: true })
      return log('  done')
    } catch (error) {
      log(`  ${error.message}`)
      if (error.status >= 400 && error.status < 500) return // the database already settled it
      await sleep(1500)
    }
  }
}

log('Simulated feeder ready, waiting for donations (Ctrl+C to stop)')
let lastId
let lastError
for (;;) {
  try {
    const [feeding] = await rpc('claim_feeding', { p_token: token })
    if (lastError) log('connected again')
    lastError = undefined
    if (feeding && feeding.feeding_id !== lastId) {
      lastId = feeding.feeding_id
      log(`Food for ${clean(feeding.pet_name)}, thanks to ${clean(feeding.donor_name)}`)
      await sleep(PORTION_MS)
      await complete(feeding.feeding_id)
      continue // there may be a queue
    }
  } catch (error) {
    if (error.message !== lastError) log(error.message)
    lastError = error.message
  }
  await sleep(POLL_MS)
}
