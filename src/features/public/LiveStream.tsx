import { useEffect, useRef, useState } from 'react'
import { canEmbed, twitchChannelUrl, twitchEmbedUrl } from './stream'

/**
 * A shelter's Twitch channel. Live: on screens wide enough for Twitch's player, a button loads it (nothing reaches
 * Twitch before that); on phones, a link opens Twitch. Offline: a link to the channel.
 */
export default function LiveStream({ shelter, login, live }: { shelter: string; login: string; live: boolean }) {
  const box = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(0)
  const [watching, setWatching] = useState(false)
  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const link = (
    <a className="inline-flex min-h-11 items-center font-semibold text-leaf underline" href={twitchChannelUrl(login)} target="_blank" rel="noreferrer">
      {live ? 'Ver en Twitch' : `twitch.tv/${login}`}
    </a>
  )

  if (!live) return (
    <section ref={box} className="card flex flex-wrap items-center gap-x-3 p-4" aria-label="Transmisión en vivo">
      <span aria-hidden="true">📺</span>
      <p className="text-muted">{shelter} transmite a veces en Twitch:</p>
      {link}
    </section>
  )

  return (
    <section ref={box} className="card space-y-3 p-4" aria-labelledby="live-title">
      <h2 id="live-title" className="flex items-center gap-2 text-lg font-extrabold">
        <span className="pl-live size-3 rounded-full bg-alert" aria-hidden="true" />
        En vivo ahora en Twitch
      </h2>
      {watching && canEmbed(width) ? (
        <iframe title={`Transmisión en vivo de ${shelter}`} src={twitchEmbedUrl(login, window.location.hostname)}
          className="aspect-video w-full min-w-[400px] rounded-xl border-0" style={{ minHeight: 300 }} allowFullScreen />
      ) : canEmbed(width) ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" className="btn" onClick={() => setWatching(true)}>Ver acá</button>
          <p className="text-sm text-muted">El video se carga desde Twitch.</p>
        </div>
      ) : (
        <p className="text-muted">Mirá a los animales de {shelter} en vivo, desde la app o la web de Twitch.</p>
      )}
      {link}
    </section>
  )
}
