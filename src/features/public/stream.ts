// A shelter's Twitch stream on its page. Twitch's player must be at least 400 px wide and name our site as its parent.

export const MIN_PLAYER_WIDTH = 400

export function twitchEmbedUrl(channel: string, parentHost: string): string {
  const query = new URLSearchParams({ channel, parent: parentHost, muted: 'true', autoplay: 'true' })
  return `https://player.twitch.tv/?${query}`
}

/** Phones are narrower than the player's minimum: they get a link to Twitch instead. */
export const canEmbed = (availableWidth: number) => availableWidth >= MIN_PLAYER_WIDTH

export const twitchChannelUrl = (login: string) => `https://www.twitch.tv/${encodeURIComponent(login)}`

const RESULTS: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: 'Listo: cuando transmitas en Twitch, tu página lo muestra.' },
  in_use: { ok: false, text: 'Ese canal de Twitch ya está conectado a otro refugio.' },
  failed: { ok: false, text: 'No pudimos conectar Twitch. Probá de nuevo.' },
  cancelled: { ok: false, text: 'No se conectó Twitch.' },
}

/** twitch-connect comes back to #/shelter?twitch=<result>. */
export function twitchResultFrom(hash: string) {
  const result = new URLSearchParams(hash.split('?')[1] ?? '').get('twitch')
  return (result && RESULTS[result]) || null
}
