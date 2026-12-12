import { describe, expect, it } from 'vitest'
import { canEmbed, MIN_PLAYER_WIDTH, twitchChannelUrl, twitchEmbedUrl, twitchResultFrom } from './stream'

describe('twitchEmbedUrl', () => {
  it('names our site as the parent, as Twitch requires, and starts muted', () =>
    expect(twitchEmbedUrl('refugio_mate', 'platolleno.ar'))
      .toBe('https://player.twitch.tv/?channel=refugio_mate&parent=platolleno.ar&muted=true&autoplay=true'))
  it('escapes the channel', () =>
    expect(twitchEmbedUrl('a&b', 'x.ar')).toContain('channel=a%26b'))
})

describe('canEmbed', () => {
  it('needs room for Twitch’s 400 px minimum player', () => {
    expect(MIN_PLAYER_WIDTH).toBe(400)
    expect(canEmbed(399)).toBe(false)
    expect(canEmbed(400)).toBe(true)
  })
})

describe('twitchChannelUrl', () => {
  it('links to the channel on Twitch', () => expect(twitchChannelUrl('refugio_mate')).toBe('https://www.twitch.tv/refugio_mate'))
})

describe('twitchResultFrom', () => {
  it('reads how connecting Twitch went', () => {
    expect(twitchResultFrom('#/shelter?twitch=ok')).toEqual({ ok: true, text: 'Listo: cuando transmitas en Twitch, tu página lo muestra.' })
    expect(twitchResultFrom('#/shelter?twitch=in_use')?.ok).toBe(false)
    expect(twitchResultFrom('#/shelter?twitch=failed')?.ok).toBe(false)
    expect(twitchResultFrom('#/shelter?twitch=cancelled')?.ok).toBe(false)
    expect(twitchResultFrom('#/shelter?mp=ok')).toBeNull()
  })
})
