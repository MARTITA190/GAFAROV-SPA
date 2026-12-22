import { describe, expect, it } from 'vitest'
import { CATALOGO_VERSION } from './catalogo.js'
import { conciliar } from './conciliacion.js'
import { filasExportacion } from './exportar.js'
import { ejecutar } from './motor.js'
import { cargarInicial, crearAdaptador, validarEstado } from './persistencia.js'
import { largoCola, posicion } from './reglas.js'
import { relojFijo } from './reloj.js'
import { crearSemilla, reconstruirSemilla } from './semilla.js'

const reloj = relojFijo('2026-12-18T13:00:00Z')
const run = (e, id, tipo, actor, datos) => ejecutar(e, { id, tipo, actor, revisionEsperada: e.revision, datos }, reloj)
const nueva = (email, extra = {}) => ({ ritualId: 'RIT-04', franjaId: 'FRA-SAB', sector: 'femenino', nombre: 'Prueba', email, catalogoVersion: CATALOGO_VERSION, ...extra })

describe('semilla con antecedentes', () => {
  it('la semilla fija coincide con lo que explican sus 5 comandos aplicados', () => {
    expect(crearSemilla()).toEqual(reconstruirSemilla())
  })
  it('se carga tal cual, sin reejecutar comandos: mismos instantes, correlativos y cupos', () => {
    const m = new Map()
    const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }
    const { estado } = cargarInicial(crearAdaptador(st), crearSemilla)
    expect(estado.comandos.map((c) => c.instante)).toEqual(crearSemilla().comandos.map((c) => c.instante))
    expect(estado.entidades.inscripciones.map((i) => i.id)).toEqual(['INS-0001', 'INS-0002', 'INS-0003', 'INS-0004', 'INS-0005'])
    expect(estado.eventos.map((e) => e.id)).toEqual(['EVT-0001', 'EVT-0002', 'EVT-0003', 'EVT-0004', 'EVT-0005'])
    expect(largoCola(estado, 'RIT-04', 'FRA-SAB')).toBe(3)
  })
  it('cada comando guarda id, tipo, entidad, actor, instante, revisión esperada y datos', () => {
    for (const c of crearSemilla().comandos)
      for (const k of ['id', 'tipo', 'entidad', 'actor', 'instante', 'revisionEsperada', 'datos']) expect(c[k], `${c.id}.${k}`).toBeDefined()
  })
  it('cada evento guarda comando origen, estado anterior y nuevo, efecto y motivo', () => {
    let e = crearSemilla()
    const p = run(e, 'P1', 'proponerCambio', 'ACT-REC', { inscripcionId: 'INS-0002', versionPartida: 1, cambios: { nombre: 'Carla Méndez Paz' }, motivo: 'Falta el segundo apellido' })
    e = run(p.estado, 'D1', 'decidirPropuesta', 'ACT-COO', { propuestaId: p.resultado.propuestaId, decision: 'aprobada' }).estado
    for (const ev of e.eventos) for (const k of ['comandoId', 'estadoAnterior', 'estadoNuevo', 'efecto']) expect(ev, ev.id).toHaveProperty(k)
    const ajuste = e.eventos.at(-1)
    expect(ajuste).toMatchObject({ tipo: 'DatosCorregidos', motivo: 'Falta el segundo apellido', propuestaId: 'PROP-0003', estadoAnterior: { nombre: 'Carla Méndez' } })
  })
  it('las dos propuestas sembradas no tienen efectos confirmados y usan dos actores distintos', () => {
    const s = crearSemilla()
    const props = s.entidades.propuestas
    expect(props.map((p) => p.estado)).toEqual(['pendiente', 'rechazada'])
    for (const p of props) {
      for (const k of ['inscripcionId', 'versionPartida', 'cambios', 'motivo', 'creador', 'estado']) expect(p[k]).toBeDefined()
      expect(s.entidades.inscripciones.some((i) => i.id === p.inscripcionId)).toBe(true)
      expect(s.eventos.some((e) => e.entidadId === p.id || e.propuestaId === p.id)).toBe(false)
    }
    expect(props[1].decisor).toBe('ACT-COO')
    expect(props[1].creador).toBe('ACT-REC')
    expect(s.entidades.inscripciones.every((i) => i.version === 1)).toBe(true)
  })
})

describe('precios', () => {
  it('se congelan al confirmar; las inscripciones nuevas usan el catálogo vigente', () => {
    let e = crearSemilla()
    // Cambio de precio vigente (solo en la prueba: la demo no edita el catálogo).
    e = { ...e, entidades: { ...e.entidades, rituales: e.entidades.rituales.map((r) => (r.id === 'RIT-04' ? { ...r, precioUSD: 130 } : r)) } }
    const r = run(e, 'N1', 'inscribir', 'ACT-WEB', nueva('n1@example.com'))
    const ins = r.estado.entidades.inscripciones
    expect(ins.find((i) => i.id === 'INS-0001').importeReferenciaUSD).toBe(120)
    expect(ins.find((i) => i.id === 'INS-0006').importeReferenciaUSD).toBe(130)
    expect(conciliar(r.estado, filasExportacion(r.estado)).coincide).toBe(true)
  })
})

describe('archivo', () => {
  it('excluye de listas y contadores, conserva el registro y sus referencias', () => {
    const r = run(crearSemilla(), 'A1', 'archivar', 'ACT-REC', { inscripcionId: 'INS-0003', motivo: 'Ya no puede los jueves' })
    const e = r.estado
    expect(largoCola(e, 'RIT-02', 'FRA-JUE')).toBe(0)
    expect(posicion(e, 'INS-0003')).toBeNull()
    expect(filasExportacion(e).some((f) => f.id === 'INS-0003')).toBe(false)
    expect(filasExportacion(e, { incluirArchivadas: true }).find((f) => f.id === 'INS-0003').estado).toBe('Archivada')
    expect(e.entidades.propuestas.find((p) => p.id === 'PROP-0001').inscripcionId).toBe('INS-0003')
    expect(validarEstado(e)).toEqual([])
    expect(e.eventos.filter((x) => x.entidadId === 'INS-0003').map((x) => x.tipo)).toEqual(['InscripcionCreada', 'InscripcionArchivada'])
  })
})

describe('conciliación de comandos y eventos', () => {
  it('la semilla concilia: 5 aplicados con evento, 1 rechazado sin evento, revisiones consecutivas', () => {
    const c = conciliar(crearSemilla(), filasExportacion(crearSemilla()))
    expect(c.comandos).toMatchObject({ aplicados: 5, rechazados: 1, eventos: 5, revisionesConsecutivas: true, coincide: true })
    expect(c.coincide).toBe(true)
  })
  it('si falta un evento, la diferencia se informa en vez de ocultarse', () => {
    const s = crearSemilla()
    s.eventos = s.eventos.slice(0, 4)
    const c = conciliar(s, filasExportacion(s))
    expect(c.coincide).toBe(false)
    expect(c.comandos.aplicadosSinEvento).toEqual(['CMD-S005'])
  })
})
