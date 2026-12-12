import type { ReactNode } from 'react'
import { contactEmail, LEGAL_UPDATED } from './legal'

const EMAIL = contactEmail(import.meta.env.VITE_CONTACT_EMAIL as string | undefined)

function Contact() {
  return EMAIL
    ? <a className="font-semibold text-leaf underline" href={`mailto:${EMAIL}`}>{EMAIL}</a>
    : <strong>[correo de contacto, a completar]</strong>
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="card mx-auto mt-4 max-w-2xl p-5 sm:p-8 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-extrabold [&_li]:mt-1 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      <p className="text-sm text-muted">Última actualización: {LEGAL_UPDATED}.</p>
      {children}
    </article>
  )
}

export function Privacy() {
  return (
    <Page title="Política de privacidad">
      <p>
        Plato Lleno es un sitio sin fines de lucro que conecta refugios de animales de Rosario con personas que quieren adoptar.
        Acá te contamos qué datos guardamos, para qué y qué podés hacer con ellos. Si tenés dudas, escribinos a <Contact />.
      </p>

      <h2>Qué datos guardamos</h2>
      <ul>
        <li><strong>Si pedís adoptar:</strong> tu nombre, tu teléfono, dónde viviría el animal y el mensaje que escribas. Si guardás tus solicitudes, también tu correo.</li>
        <li><strong>Si sumás un refugio:</strong> el correo y la contraseña de la cuenta (la contraseña se guarda cifrada); el nombre, barrio, teléfono y descripción del refugio, que son públicos; y la persona a cargo, la dirección, las redes y el CUIT, que solo ven el refugio y quienes administran el sitio.</li>
        <li><strong>Si donás:</strong> el monto, para qué es, el nombre que quieras mostrar (o "Anónimo") y el número de la operación. El pago lo hacés en Mercado Pago: tus datos de pago y tu tarjeta quedan ahí, no los vemos.</li>
        <li><strong>Para que el sitio funcione:</strong> tu navegador guarda tu sesión. No usamos publicidad ni herramientas de seguimiento.</li>
      </ul>

      <h2>Para qué los usamos</h2>
      <ul>
        <li>Para que el refugio te contacte por la adopción que pediste.</li>
        <li>Para avisarte por correo cuando hay novedades de tu solicitud o de tu refugio.</li>
        <li>Para revisar que cada refugio sea real antes de publicarlo.</li>
        <li>Para evitar abusos: hay un límite de solicitudes por día y los refugios pueden reportar solicitudes falsas.</li>
      </ul>

      <h2>Quién los ve</h2>
      <p>
        El refugio ve los datos de las solicitudes para sus animales. Quienes administran el sitio los ven para revisar refugios y reportes.
        No vendemos ni compartimos tus datos con nadie más.
      </p>
      <p>
        Usamos estos servicios para que el sitio funcione: Supabase guarda la base de datos y las cuentas, un servicio de correo manda los avisos
        y Mercado Pago cobra las donaciones, con su propia política de privacidad. Si un refugio transmite en Twitch y tocás
        «Ver acá», el video se carga desde Twitch, que recibe tu dirección IP y puede usar sus cookies; antes de tocarlo, Twitch no recibe nada.
        Si un refugio conecta su canal, guardamos solo el nombre y el número del canal. Sus servidores pueden estar fuera de Argentina.
        Al usar el sitio, aceptás que tus datos se guarden ahí.
      </p>

      <h2>Cuánto tiempo los guardamos</h2>
      <ul>
        <li>El teléfono de una solicitud, hasta un año después de que se cierra.</li>
        <li>Una sesión sin cuenta y sin solicitudes, 30 días.</li>
        <li>El registro de los correos que mandamos, 90 días.</li>
        <li>Tu cuenta, hasta que la borres.</li>
      </ul>

      <h2>Tus derechos</h2>
      <p>
        Podés ver, descargar, corregir y borrar tus datos. Para descargarlos o borrar tu cuenta, entrá a <a className="font-semibold text-leaf underline" href="#/me">Mis solicitudes</a> o
        a tu panel de refugio. Para cualquier otro pedido, escribinos a <Contact />: te respondemos en un plazo de 10 días.
      </p>
      <p className="text-sm text-muted">
        El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores
        a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley N° 25.326.
        La Agencia de Acceso a la Información Pública, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las
        denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de
        protección de datos personales.
      </p>

      <h2>Cambios</h2>
      <p>Si cambiamos esta política, actualizamos la fecha de arriba. Cada solicitud y cada refugio quedan con la versión vigente cuando se enviaron.</p>
    </Page>
  )
}

export function Terms() {
  return (
    <Page title="Términos de uso">
      <p>Plato Lleno es un sitio gratuito y sin fines de lucro donde los refugios de Rosario muestran sus animales y las personas piden adoptarlos.</p>

      <h2>Adopciones</h2>
      <p>
        Cada refugio decide sobre sus adopciones: revisa las solicitudes, llama a quien elige y coordina la entrega. Plato Lleno no participa de esas
        decisiones ni garantiza el resultado de una adopción.
      </p>

      <h2>Refugios</h2>
      <ul>
        <li>Los datos del refugio tienen que ser verdaderos. Los revisamos antes de publicarlo.</li>
        <li>Cada refugio es responsable de lo que publica y de cómo trata a los animales y a las personas que adoptan.</li>
        <li>Podemos suspender un refugio que dé datos falsos, use el sitio para otra cosa o no cuide a sus animales.</li>
      </ul>

      <h2>Donaciones</h2>
      <p>
        Las donaciones se pagan por Mercado Pago y el dinero va directo a la cuenta de Mercado Pago del refugio, que decide cómo usarlo
        para lo que elegiste (la comida o lo que más necesite). Plato Lleno no recibe ni guarda ese dinero. El refugio puede elegir aportar un porcentaje,
        que también puede ser cero, para mantener el sitio: Mercado Pago lo descuenta de cada donación. Las devoluciones se piden al refugio
        o por Mercado Pago.
      </p>

      <h2>Lo que no se puede hacer</h2>
      <ul>
        <li>Mandar solicitudes falsas o de mala fe, o hacerse pasar por otra persona.</li>
        <li>Publicar contenido ofensivo o que no tenga que ver con la adopción de animales.</li>
        <li>Intentar entrar a datos o cuentas de otras personas.</li>
      </ul>
      <p>Podés reportar cualquier publicación o solicitud que no esté bien.</p>

      <h2>Responsabilidad</h2>
      <p>
        Hacemos lo posible para que el sitio funcione bien y siempre, pero no podemos garantizarlo. Plato Lleno no responde por lo que publiquen
        los refugios ni por los acuerdos entre refugios y personas que adoptan.
      </p>

      <h2>Ley aplicable</h2>
      <p>Estos términos se rigen por las leyes de la República Argentina. Para cualquier conflicto, son competentes los tribunales de Rosario, Santa Fe.</p>

      <h2>Contacto</h2>
      <p>Escribinos a <Contact />.</p>
    </Page>
  )
}
