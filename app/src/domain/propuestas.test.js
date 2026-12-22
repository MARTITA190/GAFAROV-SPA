import { describe, expect, it } from 'vitest'
import { ejecutar } from './motor.js'
import { cola } from './reglas.js'
import { relojFijo } from './reloj.js'
import { crearSemilla } from './semilla.js'

const reloj = relojFijo('2026-12-18T13:00:00Z')
const run = (e, id, tipo, actor, datos) => ejecutar(e, { id, tipo, actor, revisionEsperada: e.revision, datos }, reloj)
// Foto de todas las colas: id, posición y versión de cada inscripción activa.
const colas = (e) => Object.fromEntries(e.entidades.rituales.flatMap((r) => e.entidades.franjas.map((f) =>
  [`${r.id}/${f.id}`, cola(e, r.id, f.id).map((i, n) => `${n + 1}:${i.id}:v${i.version}`)])).filter(([, l]) => l.length))
const inscripciones = (e) => JSON.stringify(e.entidades.inscripciones)

describe('propuestas pendientes y rechazadas no alteran las colas', () => {
  it('la semilla ya tiene una pendiente y una rechazada sin efecto en las colas', () => {
    const s = crearSemilla()
    expect(colas(s)).toEqual({
      'RIT-02/FRA-JUE': ['1:INS-0003:v1'],
      'RIT-04/FRA-SAB': ['1:INS-0001:v1', '2:INS-0002:v1', '3:INS-0004:v1'],
      'RIT-05/FRA-DOM': ['1:INS-0005:v1'],
    })
  })
  it('crear una propuesta de cambio de franja y después rechazarla deja colas e inscripciones idénticas', () => {
    const s = crearSemilla()
    const p = run(s, 'P1', 'proponerCambio', 'ACT-REC', { inscripcionId: 'INS-0001', versionPartida: 1, cambios: { franjaId: 'FRA-VIE', nombre: 'Valentina Ríos Paz' }, motivo: 'Pidió el viernes' })
    expect(p.ok).toBe(true)
    expect(colas(p.estado)).toEqual(colas(s))
    expect(inscripciones(p.estado)).toBe(inscripciones(s))
    const r = run(p.estado, 'R1', 'decidirPropuesta', 'ACT-COO', { propuestaId: 'PROP-0003', decision: 'rechazada', motivo: 'El viernes no tiene lugar confirmado' })
    expect(r.ok).toBe(true)
    expect(colas(r.estado)).toEqual(colas(s))
    expect(inscripciones(r.estado)).toBe(inscripciones(s))
    expect(r.estado.eventos.filter((e) => e.entidad === 'inscripcion')).toEqual(s.eventos)
    const prop = r.estado.entidades.propuestas.find((x) => x.id === 'PROP-0003')
    expect(prop).toMatchObject({ estado: 'rechazada', creador: 'ACT-REC', decisor: 'ACT-COO', versionPartida: 1, cambios: { franjaId: 'FRA-VIE', nombre: 'Valentina Ríos Paz' } })
  })
})

describe('el historial conserva los valores anteriores', () => {
  it('al aprobar un cambio, los eventos previos no cambian y el ajuste guarda el valor anterior y el nuevo', () => {
    const s = crearSemilla()
    const previos = structuredClone(s.eventos)
    const r = run(s, 'A1', 'decidirPropuesta', 'ACT-COO', { propuestaId: 'PROP-0001', decision: 'aprobada', motivo: 'Confirmado por teléfono' })
    expect(r.estado.eventos.slice(0, previos.length)).toEqual(previos)
    const creada = r.estado.eventos.find((e) => e.entidadId === 'INS-0003' && e.tipo === 'InscripcionCreada')
    expect(creada.estadoNuevo.franjaId).toBe('FRA-JUE') // el valor original sigue en el historial
    const ajuste = r.estado.eventos.find((e) => e.tipo === 'InscripcionMovida')
    expect(ajuste).toMatchObject({ entidadId: 'INS-0003', propuestaId: 'PROP-0001', estadoAnterior: { franjaId: 'FRA-JUE', version: 1 }, estadoNuevo: { franjaId: 'FRA-DOM', version: 2 } })
    const prop = r.estado.entidades.propuestas.find((p) => p.id === 'PROP-0001')
    expect(prop).toMatchObject({ estado: 'aprobada', versionPartida: 1, creador: 'ACT-REC', decisor: 'ACT-COO', cambios: { franjaId: 'FRA-DOM' } })
    const rech = r.estado.entidades.propuestas.find((p) => p.id === 'PROP-0002')
    expect(rech).toEqual(s.entidades.propuestas.find((p) => p.id === 'PROP-0002'))
    // el comando original de la inscripción también queda igual
    expect(r.estado.comandos.find((c) => c.id === 'CMD-S003')).toEqual(s.comandos.find((c) => c.id === 'CMD-S003'))
  })
  it('una propuesta ya decidida no se puede volver a decidir ni cambiar', () => {
    const s = crearSemilla()
    const r = run(s, 'X1', 'decidirPropuesta', 'ACT-COO', { propuestaId: 'PROP-0002', decision: 'aprobada' })
    expect(r.ok).toBe(false)
    expect(r.error.mensaje).toMatch(/ya fue rechazada/)
    expect(r.estado).toBe(s)
  })
})
