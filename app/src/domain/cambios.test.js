import { describe, expect, it } from 'vitest'
import { CATALOGO_VERSION } from './catalogo.js'
import { ejecutar } from './motor.js'
import { cola, posicion } from './reglas.js'
import { estadoVacio } from './semilla.js'
import { relojFijo } from './reloj.js'

// Cambio de cola de una inscripción: propuesta + aprobación por otro perfil = ajuste vinculado.
const reloj = relojFijo('2026-12-18T13:00:00Z')
const cmd = (e, id, tipo, actor, datos) => ejecutar(e, { id, tipo, actor, revisionEsperada: e.revision, datos }, reloj)
const anotar = (e, id, franjaId, email) =>
  cmd(e, id, 'inscribir', 'ACT-WEB', { ritualId: 'RIT-04', franjaId, sector: 'femenino', nombre: 'Prueba', email, catalogoVersion: CATALOGO_VERSION }).estado
const ids = (e, f) => cola(e, 'RIT-04', f).map((i) => i.id)

function base() {
  let e = estadoVacio()
  e = anotar(e, 'C1', 'FRA-SAB', 's1@example.com') // INS-0001
  e = anotar(e, 'C2', 'FRA-SAB', 's2@example.com') // INS-0002
  e = anotar(e, 'C3', 'FRA-SAB', 's3@example.com') // INS-0003
  e = anotar(e, 'C4', 'FRA-VIE', 'v1@example.com') // INS-0004
  e = anotar(e, 'C5', 'FRA-VIE', 'v2@example.com') // INS-0005
  return e
}
const mover = (e, insId, franjaId) => {
  const p = cmd(e, 'P-' + insId, 'proponerCambio', 'ACT-REC', { inscripcionId: insId, versionPartida: 1, cambios: { franjaId }, motivo: 'Pidió cambiar de día' })
  if (!p.ok) return p
  return cmd(p.estado, 'D-' + insId, 'decidirPropuesta', 'ACT-COO', { propuestaId: p.resultado.propuestaId, decision: 'aprobada' })
}

describe('cambiar una inscripción de cola', () => {
  it('entra última en la cola de destino; ambas colas conservan el orden y nadie cambia de id', () => {
    const e = base()
    const r = mover(e, 'INS-0002', 'FRA-VIE')
    expect(r.ok).toBe(true)
    expect(ids(r.estado, 'FRA-SAB')).toEqual(['INS-0001', 'INS-0003'])
    expect(ids(r.estado, 'FRA-VIE')).toEqual(['INS-0004', 'INS-0005', 'INS-0002'])
    expect(r.resultado.posicion).toBe(3)
    expect(r.estado.entidades.inscripciones.map((i) => i.id)).toEqual(e.entidades.inscripciones.map((i) => i.id))
  })
  it('conserva antecedentes: los eventos previos quedan iguales y el ajuste apunta a su propuesta', () => {
    const e = base()
    const r = mover(e, 'INS-0002', 'FRA-VIE')
    expect(r.estado.eventos.slice(0, e.eventos.length)).toEqual(e.eventos)
    const aj = r.estado.eventos.at(-1)
    expect(aj).toMatchObject({ tipo: 'InscripcionMovida', entidadId: 'INS-0002', estadoAnterior: { franjaId: 'FRA-SAB' }, estadoNuevo: { franjaId: 'FRA-VIE' } })
    expect(r.estado.entidades.propuestas.find((p) => p.id === aj.propuestaId).estado).toBe('aprobada')
    expect(r.estado.entidades.inscripciones.find((i) => i.id === 'INS-0002').importeReferenciaUSD).toBe(120)
  })
  it('si la cola de destino está llena, se rechaza y no se escribe nada', () => {
    let e = base()
    for (let n = 3; n <= 10; n++) e = anotar(e, 'L' + n, 'FRA-VIE', `v${n}@example.com`)
    expect(ids(e, 'FRA-VIE')).toHaveLength(10)
    const r = mover(e, 'INS-0001', 'FRA-VIE')
    expect(r.ok).toBe(false)
    expect(r.error.mensaje).toMatch(/Lista completa/)
    expect(r.estado).toBe(e)
  })
  it('si el email ya está en la cola de destino, se rechaza', () => {
    let e = base()
    e = anotar(e, 'C6', 'FRA-VIE', 's1@example.com')
    const r = mover(e, 'INS-0001', 'FRA-VIE')
    expect(r.ok).toBe(false)
    expect(r.error.campos.email).toMatch(/ya está anotado/)
  })
  it('si la inscripción cambió desde la propuesta, aprobarla da conflicto y no escribe', () => {
    let e = base()
    const p1 = cmd(e, 'PA', 'proponerCambio', 'ACT-REC', { inscripcionId: 'INS-0002', versionPartida: 1, cambios: { franjaId: 'FRA-VIE' }, motivo: 'A' })
    const p2 = cmd(p1.estado, 'PB', 'proponerCambio', 'ACT-REC', { inscripcionId: 'INS-0002', versionPartida: 1, cambios: { nombre: 'Otra' }, motivo: 'B' })
    e = cmd(p2.estado, 'DA', 'decidirPropuesta', 'ACT-COO', { propuestaId: p1.resultado.propuestaId, decision: 'aprobada' }).estado
    const r = cmd(e, 'DB', 'decidirPropuesta', 'ACT-COO', { propuestaId: p2.resultado.propuestaId, decision: 'aprobada' })
    expect(r.ok).toBe(false)
    expect(r.error.codigo).toBe('CONFLICTO_VERSION')
    expect(r.estado).toBe(e)
  })
  it('una corrección sin cambio de franja mantiene la posición', () => {
    const e = base()
    const p = cmd(e, 'PN', 'proponerCambio', 'ACT-REC', { inscripcionId: 'INS-0002', versionPartida: 1, cambios: { nombre: 'Nombre corregido' }, motivo: 'Error de tipeo' })
    const r = cmd(p.estado, 'DN', 'decidirPropuesta', 'ACT-COO', { propuestaId: p.resultado.propuestaId, decision: 'aprobada' })
    expect(r.estado.eventos.at(-1).tipo).toBe('DatosCorregidos')
    expect(posicion(r.estado, 'INS-0002')).toBe(2)
  })
})
