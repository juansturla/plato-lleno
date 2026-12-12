// The email notices, in plain text. Pure: the send-emails function and the tests (vitest) both import it.

export type Mail = { subject: string; text: string }
type Data = Record<string, unknown>

const str = (data: Data, key: string) => String(data[key] ?? '')
/** Names come from users: a subject stays on one line and short. */
const subject = (text: string) => text.replace(/[\r\n]+/g, ' ').trim().slice(0, 150)
const signature = '\n\n— Plato Lleno, refugios de Rosario'

export function render(kind: string, data: Data, site: string): Mail {
  const base = site.replace(/\/+$/, '')
  const pet = str(data, 'pet')
  const shelter = str(data, 'shelter')
  const note = str(data, 'note')
  let mail: Mail

  switch (kind) {
    case 'application_received':
      mail = {
        subject: `Nueva solicitud para adoptar a ${pet}`,
        text: `${str(data, 'applicant')} quiere adoptar a ${pet}.\n\nMirá la solicitud y su teléfono en tu panel: ${base}/#/shelter`,
      }
      break
    case 'application_decided':
      mail = data.status === 'accepted'
        ? {
            subject: `¡${shelter} aceptó tu solicitud para ${pet}!`,
            text: `${shelter} quiere conocerte y te va a llamar para coordinar.\n\nPodés ver tus solicitudes en ${base}/#/me`,
          }
        : {
            subject: `Novedades sobre tu solicitud para ${pet}`,
            text: (data.adopted_by_other
              ? `${pet} ya encontró familia, así que ${shelter} no va a seguir adelante con tu solicitud.`
              : `${shelter} no va a seguir adelante con tu solicitud para ${pet}.`)
              + `\n\nGracias por querer adoptar. Hay más animales esperando una familia: ${base}/#/`,
          }
      break
    case 'shelter_reviewed':
      if (data.status === 'approved') {
        mail = data.previous === 'suspended'
          ? { subject: `${shelter} vuelve a estar publicado`, text: `Tu refugio y sus animales se ven de nuevo en el sitio: ${base}/#/shelter` }
          : { subject: `¡${shelter} ya está publicado!`, text: `Revisamos tus datos y ya podés cargar tus animales: ${base}/#/shelter` }
      } else if (data.status === 'rejected') {
        mail = {
          subject: `Revisamos ${shelter}: faltan algunos cambios`,
          text: `Antes de publicar tu refugio necesitamos algunos cambios:\n\n${note}\n\nCorregí los datos y mandalo de nuevo desde ${base}/#/shelter`,
        }
      } else if (data.status === 'suspended') {
        mail = {
          subject: `${shelter} está suspendido`,
          text: `Tu refugio y sus animales no se ven en el sitio por ahora. El motivo:\n\n${note}\n\nPodés ver el estado en ${base}/#/shelter`,
        }
      } else throw new Error(`unknown shelter status: ${str(data, 'status')}`)
      break
    case 'shelter_waiting':
      mail = {
        subject: `Refugio para revisar: ${shelter}`,
        text: `${shelter} ${data.again ? 'hizo los cambios y lo mandó de nuevo' : 'se sumó y espera tu revisión'}.\n\nRevisalo en ${base}/#/admin`,
      }
      break
    case 'mp_disconnected':
      mail = {
        subject: 'Reconectá Mercado Pago para seguir recibiendo donaciones',
        text: `La conexión de ${shelter} con Mercado Pago dejó de funcionar (quizás se quitó el permiso desde Mercado Pago), `
          + `así que tu página ya no ofrece donar.\n\nVolvé a conectarla desde tu panel: ${base}/#/shelter`,
      }
      break
    default:
      throw new Error(`unknown notice: ${kind}`)
  }
  return { subject: subject(mail.subject), text: mail.text + signature }
}
