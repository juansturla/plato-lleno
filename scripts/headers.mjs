// Prints the site's security headers as a _headers file (Netlify, Cloudflare Pages) for the Supabase URL in the environment.
//   VITE_SUPABASE_URL=https://<ref>.supabase.co npm run headers > dist/_headers
import { headersFile, securityHeaders } from '../src/lib/headers.ts'

const url = process.env.VITE_SUPABASE_URL
if (!url) { console.error('Set VITE_SUPABASE_URL to the production Supabase URL.'); process.exit(1) }
process.stdout.write(headersFile(securityHeaders(url)))
