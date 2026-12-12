import { describe, expect, it } from 'vitest'
import { render } from './emails.ts'

const site = 'https://platolleno.ar'

describe('render', () => {
  it('tells a shelter about a new application, without the phone', () => {
    const mail = render('application_received', { pet: 'Bruno', applicant: 'Marina', shelter: 'Mate y Ladrido' }, site)
    expect(mail.subject).toBe('Nueva solicitud para adoptar a Bruno')
    expect(mail.text).toContain('Marina quiere adoptar a Bruno')
    expect(mail.text).toContain(`${site}/#/shelter`)
  })

  it('tells the applicant the shelter accepted', () => {
    const mail = render('application_decided', { pet: 'Bruno', shelter: 'Mate y Ladrido', status: 'accepted' }, site)
    expect(mail.subject).toBe('¡Mate y Ladrido aceptó tu solicitud para Bruno!')
    expect(mail.text).toContain('te va a llamar')
    expect(mail.text).toContain(`${site}/#/me`)
  })

  it('turns an applicant down kindly, and says why when another family adopted', () => {
    const plain = render('application_decided', { pet: 'Bruno', shelter: 'Mate y Ladrido', status: 'rejected', adopted_by_other: false }, site)
    expect(plain.subject).toBe('Novedades sobre tu solicitud para Bruno')
    expect(plain.text).toContain('no va a seguir adelante')
    expect(plain.text).toContain(`${site}/#/`)
    const other = render('application_decided', { pet: 'Bruno', shelter: 'Mate y Ladrido', status: 'rejected', adopted_by_other: true }, site)
    expect(other.text).toContain('Bruno ya encontró familia')
  })

  it('tells a shelter it was approved, or restored', () => {
    expect(render('shelter_reviewed', { shelter: 'Patitas', status: 'approved', previous: 'pending' }, site).subject)
      .toBe('¡Patitas ya está publicado!')
    expect(render('shelter_reviewed', { shelter: 'Patitas', status: 'approved', previous: 'suspended' }, site).subject)
      .toBe('Patitas vuelve a estar publicado')
  })

  it('passes on the admin note when rejecting or suspending', () => {
    const rejected = render('shelter_reviewed', { shelter: 'Patitas', status: 'rejected', note: 'Falta el teléfono' }, site)
    expect(rejected.subject).toBe('Revisamos Patitas: faltan algunos cambios')
    expect(rejected.text).toContain('Falta el teléfono')
    expect(rejected.text).toContain(`${site}/#/shelter`)
    const suspended = render('shelter_reviewed', { shelter: 'Patitas', status: 'suspended', note: 'Datos falsos' }, site)
    expect(suspended.subject).toBe('Patitas está suspendido')
    expect(suspended.text).toContain('Datos falsos')
  })

  it('asks admins to review a shelter', () => {
    const mail = render('shelter_waiting', { shelter: 'Patitas', again: true }, site)
    expect(mail.subject).toBe('Refugio para revisar: Patitas')
    expect(mail.text).toContain('lo mandó de nuevo')
    expect(mail.text).toContain(`${site}/#/admin`)
  })

  it('asks a shelter to reconnect Mercado Pago when the connection stops working', () => {
    const mail = render('mp_disconnected', { shelter: 'Patitas' }, site)
    expect(mail.subject).toBe('Reconectá Mercado Pago para seguir recibiendo donaciones')
    expect(mail.text).toContain('Patitas')
    expect(mail.text).toContain(`${site}/#/shelter`)
  })

  it('keeps subjects on one line and short', () => {
    const mail = render('application_received', { pet: 'Bruno\r\nBcc: x@y.z', applicant: 'A', shelter: 'S' }, site)
    expect(mail.subject).not.toMatch(/[\r\n]/)
    expect(render('shelter_waiting', { shelter: 'x'.repeat(300) }, site).subject.length).toBeLessThanOrEqual(150)
  })

  it('refuses an unknown kind', () => {
    expect(() => render('nope', {}, site)).toThrow('unknown notice: nope')
  })

  it('drops a trailing slash from the site', () => {
    expect(render('shelter_waiting', { shelter: 'P' }, `${site}/`).text).toContain(`${site}/#/admin`)
  })
})
