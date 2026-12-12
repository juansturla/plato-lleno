// Security headers for the site's host. The page talks only to itself and the Supabase project;
// Mercado Pago's checkout is a full-page redirect, so it needs no entry here.
// `npm run headers` prints them as a _headers file; `vite preview` serves them, to check nothing breaks.

export type Headers = Record<string, string>

export function securityHeaders(supabaseUrl: string, { https = true } = {}): Headers {
  const api = new URL(supabaseUrl).origin
  const socket = api.replace(/^http/, 'ws')
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    // React writes a few style attributes (the bowl's fill, photo positions).
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${api}`,
    "font-src 'self'",
    `connect-src 'self' ${api} ${socket}`,
    // A shelter's Twitch stream, loaded only when a visitor asks for it.
    'frame-src https://player.twitch.tv',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ')
  return {
    'Content-Security-Policy': csp,
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    ...(https ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
  }
}

export function headersFile(headers: Headers): string {
  return '/*\n' + Object.entries(headers).map(([k, v]) => `  ${k}: ${v}\n`).join('')
}
