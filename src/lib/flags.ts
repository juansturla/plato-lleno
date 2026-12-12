/**
 * Donations go through Mercado Pago (Edge Functions create-donation and mp-webhook). Off unless the build sets
 * VITE_DONATIONS_OPEN=true: in production, once the platform's Mercado Pago app is set up (docs/production-setup.md).
 */
export const DONATIONS_OPEN = import.meta.env.VITE_DONATIONS_OPEN === 'true'

/**
 * Shelters can connect their Twitch channel (Edge Functions twitch-connect and twitch-webhook). Off unless the build sets
 * VITE_STREAMS_OPEN=true: in production, once the platform's Twitch app is set up (docs/production-setup.md).
 */
export const STREAMS_OPEN = import.meta.env.VITE_STREAMS_OPEN === 'true'
