/** Where Mercado Pago sends donors back. The donation counts once Mercado Pago confirms it to the site. */
export default function Thanks() {
  const status = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('status')
  const failed = status === 'rejected' || status === 'null' || status === 'failure'
  return (
    <section className="card mx-auto mt-4 max-w-md p-6 text-center" role="status">
      <p className="text-5xl" aria-hidden="true">{failed ? '😕' : '💛'}</p>
      <h1 className="mt-3 text-2xl font-extrabold">{failed ? 'No se completó el pago' : '¡Gracias por tu donación!'}</h1>
      <p className="mt-2 text-muted">
        {failed ? 'No se te cobró nada. Si querés, probá de nuevo.'
          : 'El dinero va directo al refugio. Cuando Mercado Pago confirme el pago, se suma a lo que recibió.'}
      </p>
      <a className="btn mt-5 w-full" href="#/">Ver más animales</a>
    </section>
  )
}
