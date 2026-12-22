import { describe, expect, it } from 'vitest'
import { CATALOGO_VERSION } from './catalogo.js'
import { ejecutar } from './motor.js'
import { cola, posicion, porcentaje, promedio, largoCola, listaCompleta } from './reglas.js'
import { crearSemilla, estadoVacio } from './semilla.js'
import { relojFijo, proximaFecha } from './reloj.js'
import { crearAdaptador, cargarInicial, interpretarCopia, persistir, CLAVE_ESTADO } from './persistencia.js'
import { conciliar } from './conciliacion.js'
import { filasExportacion, aCSV } from './exportar.js'

const reloj = relojFijo('2026-12-18T13:00:00Z')
const memoria = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }
}
const datosIns = (extra = {}) => ({ ritualId: 'RIT-04', franjaId: 'FRA-SAB', sector: 'femenino', nombre: 'Prueba', email: 'prueba@example.com', catalogoVersion: CATALOGO_VERSION, ...extra })
const inscribir = (estado, id, extra, actor = 'ACT-WEB') =>
  ejecutar(estado, { id, tipo: 'inscribir', actor, revisionEsperada: estado.revision, datos: datosIns(extra) }, reloj)

describe('semilla', () => {
  it('tiene 6 comandos: 5 aplicados con revisiones consecutivas y 1 rechazado sin evento', () => {
    const s = crearSemilla()
    expect(s.comandos).toHaveLength(6)
    const ap = s.comandos.filter((c) => c.estado === 'aplicado')
    expect(ap.map((c) => c.revisionResultante)).toEqual([1, 2, 3, 4, 5])
    const rech = s.comandos.find((c) => c.estado === 'rechazado')
    expect(s.eventos.some((e) => e.comandoId === rech.id)).toBe(false)
    expect(s.revision).toBe(5)
    expect(s.entidades.propuestas.map((p) => p.estado).sort()).toEqual(['pendiente', 'rechazada'])
    for (const p of s.entidades.propuestas) if (p.decisor) expect(p.decisor).not.toBe(p.creador)
  })
  it('se carga solo si no existe la clave propia y no vuelve a ejecutar antecedentes', () => {
    const st = memoria()
    const a = crearAdaptador(st)
    const r1 = cargarInicial(a, crearSemilla)
    expect(r1.sembrada).toBe(true)
    const r2 = cargarInicial(a, () => { throw new Error('no debería sembrar') })
    expect(r2.estado.revision).toBe(5)
    expect(r2.estado.entidades.inscripciones).toHaveLength(5)
  })
})

describe('lista de espera', () => {
  it('caso de aceptación: con 3 en Tradiciones rusas sábado tarde, la siguiente queda en el puesto 4', () => {
    const r = inscribir(crearSemilla(), 'CMD-T1', { email: 'nueva@example.com' })
    expect(r.ok).toBe(true)
    expect(r.resultado.posicion).toBe(4)
  })
  it('compara emails sin espacios en los extremos ni mayúsculas', () => {
    const r = inscribir(crearSemilla(), 'CMD-T2', { email: '  Carla.MENDEZ@Example.com ' })
    expect(r.ok).toBe(false)
    expect(r.error.campos.email).toMatch(/ya está anotado/)
  })
  it('el mismo email sí puede anotarse en otra franja', () => {
    const r = inscribir(crearSemilla(), 'CMD-T3', { email: 'carla.mendez@example.com', franjaId: 'FRA-VIE' })
    expect(r.ok).toBe(true)
    expect(r.resultado.posicion).toBe(1)
  })
  it('al llegar a 10 la combinación se cierra con «Lista completa»', () => {
    let e = estadoVacio()
    for (let n = 1; n <= 10; n++) e = inscribir(e, `C-${n}`, { email: `p${n}@example.com` }).estado
    expect(largoCola(e, 'RIT-04', 'FRA-SAB')).toBe(10)
    expect(listaCompleta(e, 'RIT-04', 'FRA-SAB')).toBe(true)
    const r = inscribir(e, 'C-11', { email: 'p11@example.com' })
    expect(r.ok).toBe(false)
    expect(r.error.mensaje).toMatch(/Lista completa/)
    expect(r.estado).toBe(e)
  })
  it('el ritual para dos no usa sector; los demás lo exigen', () => {
    expect(inscribir(estadoVacio(), 'X1', { ritualId: 'RIT-05', sector: null }).ok).toBe(true)
    expect(inscribir(estadoVacio(), 'X2', { ritualId: 'RIT-05', sector: 'femenino' }).error.campos.sector).toBeTruthy()
    expect(inscribir(estadoVacio(), 'X3', { sector: null }).error.campos.sector).toBeTruthy()
    expect(inscribir(estadoVacio(), 'X4', { sector: 'masculino' }).ok).toBe(true)
  })
  it('congela el precio al confirmar', () => {
    const r = inscribir(estadoVacio(), 'X5', { ritualId: 'RIT-03' })
    expect(r.estado.entidades.inscripciones[0].importeReferenciaUSD).toBe(80)
  })
})

describe('Espera de ritual por franja (colas independientes)', () => {
  it('con dos personas en A y ninguna en B, una nueva en B recibe posición 1; su reintento no agrega a nadie ni altera A', () => {
    let e = estadoVacio() // fixture aislada: A = RIT-01 · Jueves, B = RIT-01 · Domingo
    e = inscribir(e, 'A1', { ritualId: 'RIT-01', franjaId: 'FRA-JUE', sector: 'masculino', email: 'a1@example.com' }).estado
    e = inscribir(e, 'A2', { ritualId: 'RIT-01', franjaId: 'FRA-JUE', sector: 'masculino', email: 'a2@example.com' }).estado
    const colaA = cola(e, 'RIT-01', 'FRA-JUE').map((i) => i.id)
    const cmd = { id: 'B1', tipo: 'inscribir', actor: 'ACT-WEB', revisionEsperada: e.revision,
      datos: datosIns({ ritualId: 'RIT-01', franjaId: 'FRA-DOM', sector: 'masculino', email: 'b1@example.com' }) }
    const r1 = ejecutar(e, cmd, reloj)
    expect(r1.resultado.posicion).toBe(1)
    const r2 = ejecutar(r1.estado, cmd, reloj)
    expect(r2.ok).toBe(true)
    expect(r2.repetido).toBe(true)
    expect(r2.estado).toBe(r1.estado)
    expect(r2.resultado).toEqual(r1.resultado)
    expect(largoCola(r2.estado, 'RIT-01', 'FRA-DOM')).toBe(1)
    expect(cola(r2.estado, 'RIT-01', 'FRA-JUE').map((i) => i.id)).toEqual(colaA)
  })
})

describe('comandos', () => {
  it('mismo id y mismos datos: un solo efecto y el mismo resultado', () => {
    const s = crearSemilla()
    const cmd = { id: 'CMD-D', tipo: 'inscribir', actor: 'ACT-WEB', revisionEsperada: 5, datos: datosIns({ email: 'd@example.com' }) }
    const r1 = ejecutar(s, cmd, reloj)
    const r2 = ejecutar(r1.estado, { ...cmd, datos: { ...cmd.datos, email: ' D@EXAMPLE.com ' } }, reloj)
    expect(r2.repetido).toBe(true)
    expect(r2.resultado).toEqual(r1.resultado)
    expect(r2.estado.entidades.inscripciones).toHaveLength(6)
    expect(r2.estado.eventos).toHaveLength(r1.estado.eventos.length)
  })
  it('mismo id con otros datos se rechaza sin tocar el estado', () => {
    const s = crearSemilla()
    const r1 = inscribir(s, 'CMD-E', { email: 'e@example.com' })
    const r2 = inscribir(r1.estado, 'CMD-E', { email: 'otra@example.com' })
    expect(r2.ok).toBe(false)
    expect(r2.error.codigo).toBe('ID_REUTILIZADO')
    expect(r2.estado).toBe(r1.estado)
  })
  it('revisión esperada anterior: conflicto explícito y ninguna escritura; al revisar de nuevo se puede confirmar', () => {
    const s = crearSemilla()
    const otro = inscribir(s, 'CMD-O', { email: 'otro@example.com' }).estado
    const cmd = { id: 'CMD-V', tipo: 'inscribir', actor: 'ACT-WEB', revisionEsperada: 5, datos: datosIns({ email: 'v@example.com' }) }
    const r = ejecutar(otro, cmd, reloj)
    expect(r.ok).toBe(false)
    expect(r.error.codigo).toBe('CONFLICTO_REVISION')
    expect(r.estado).toBe(otro)
    const r2 = ejecutar(otro, { ...cmd, revisionEsperada: otro.revision }, reloj)
    expect(r2.resultado.posicion).toBe(5)
  })
  it('la propuesta aprobada mueve a la cola de destino como ajuste vinculado, sin renumerar ids ni reescribir antecedentes', () => {
    const s = crearSemilla()
    const antes = JSON.stringify(s.eventos)
    const r = ejecutar(s, { id: 'CMD-P', tipo: 'decidirPropuesta', actor: 'ACT-COO', revisionEsperada: 5, datos: { propuestaId: 'PROP-0001', decision: 'aprobada' } }, reloj)
    expect(r.ok).toBe(true)
    const ins = r.estado.entidades.inscripciones.find((i) => i.id === 'INS-0003')
    expect(ins.franjaId).toBe('FRA-DOM')
    expect(ins.version).toBe(2)
    expect(JSON.stringify(r.estado.eventos.slice(0, s.eventos.length))).toBe(antes)
    const ajuste = r.estado.eventos.at(-1)
    expect(ajuste.propuestaId).toBe('PROP-0001')
    expect(ajuste.estadoAnterior.franjaId).toBe('FRA-JUE')
    expect(r.estado.entidades.inscripciones.map((i) => i.id)).toEqual(s.entidades.inscripciones.map((i) => i.id))
  })
  it('quien crea la propuesta no puede decidirla', () => {
    const r = ejecutar(crearSemilla(), { id: 'CMD-Q', tipo: 'decidirPropuesta', actor: 'ACT-REC', revisionEsperada: 5, datos: { propuestaId: 'PROP-0001', decision: 'aprobada' } }, reloj)
    expect(r.error.codigo).toBe('PERMISO')
  })
  it('archivar saca de la lista activa, conserva el registro y no renumera', () => {
    const s = crearSemilla()
    const r = ejecutar(s, { id: 'CMD-A', tipo: 'archivar', actor: 'ACT-REC', revisionEsperada: 5, datos: { inscripcionId: 'INS-0001' } }, reloj)
    expect(largoCola(r.estado, 'RIT-04', 'FRA-SAB')).toBe(2)
    expect(r.estado.entidades.inscripciones).toHaveLength(5)
    expect(posicion(r.estado, 'INS-0002')).toBe(1)
    const n = inscribir(r.estado, 'CMD-N', { email: 'n@example.com' })
    expect(n.resultado.inscripcionId).toBe('INS-0006')
  })
})

describe('persistencia', () => {
  it('si falla el adaptador antes del commit, el estado anterior queda intacto; reintentar guarda una sola operación', () => {
    const st = memoria()
    const a = crearAdaptador(st)
    const s = cargarInicial(a, crearSemilla).estado
    const guardadoAntes = st.getItem(CLAVE_ESTADO)
    const roto = { ...a, guardar: () => { throw new Error('QuotaExceededError') } }
    const cmd = { id: 'CMD-F', tipo: 'inscribir', actor: 'ACT-WEB', revisionEsperada: 5, datos: datosIns({ email: 'f@example.com' }) }
    const f = persistir(roto, s, ejecutar(s, cmd, reloj))
    expect(f.ok).toBe(false)
    expect(f.error.codigo).toBe('GUARDADO')
    expect(f.estado).toBe(s)
    expect(st.getItem(CLAVE_ESTADO)).toBe(guardadoAntes)
    const ok = persistir(a, s, ejecutar(s, cmd, reloj))
    expect(ok.guardado).toBe(true)
    const again = persistir(a, ok.estado, ejecutar(ok.estado, cmd, reloj))
    expect(again.guardado).toBe(false)
    const final = JSON.parse(st.getItem(CLAVE_ESTADO))
    expect(final.comandos.filter((c) => c.id === 'CMD-F')).toHaveLength(1)
    expect(final.entidades.inscripciones).toHaveLength(6)
  })
  const v1 = () => {
    const s = crearSemilla()
    return { schemaVersion: 1, config: s.config, entidades: s.entidades }
  }
  it('migra una copia v1 válida conservando ids y cantidades', () => {
    const copia = v1()
    const r = interpretarCopia(JSON.stringify(copia))
    expect(r.ok).toBe(true)
    expect(r.migrada).toBe(true)
    expect(r.estado.revision).toBe(1)
    expect(r.estado.eventos).toEqual([])
    expect(r.estado.comandos).toEqual([])
    for (const k of Object.keys(copia.entidades))
      expect(r.estado.entidades[k].map((x) => x.id)).toEqual(copia.entidades[k].map((x) => x.id))
    expect(largoCola(r.estado, 'RIT-04', 'FRA-SAB')).toBe(3)
  })
  it('una copia con referencia inexistente, truncada o con ids duplicados se rechaza y no toca el estado previo', () => {
    const st = memoria()
    const a = crearAdaptador(st)
    cargarInicial(a, crearSemilla)
    const previo = st.getItem(CLAVE_ESTADO)
    const mala = v1()
    mala.entidades.inscripciones[0].ritualId = 'RIT-99'
    expect(interpretarCopia(JSON.stringify(mala)).ok).toBe(false)
    expect(interpretarCopia(previo.slice(0, previo.length / 2)).ok).toBe(false)
    const dup = v1()
    dup.entidades.inscripciones[1].id = dup.entidades.inscripciones[0].id
    expect(interpretarCopia(JSON.stringify(dup)).errores.join()).toMatch(/duplicados/)
    expect(interpretarCopia(JSON.stringify({ schemaVersion: 7 })).ok).toBe(false)
    expect(st.getItem(CLAVE_ESTADO)).toBe(previo)
  })
  it('una copia guardada corrupta no se re-siembra sola', () => {
    const st = memoria()
    st.setItem(CLAVE_ESTADO, '{"schemaVersion":2,"revi')
    const r = cargarInicial(crearAdaptador(st), crearSemilla)
    expect(r.ok).toBe(false)
    expect(st.getItem(CLAVE_ESTADO)).toBe('{"schemaVersion":2,"revi')
  })
})

describe('reloj y límites', () => {
  const sab = { diaSemana: 6 }
  it('la franja de hoy sigue vigente hasta las 22:00 inclusive (hora de Buenos Aires)', () => {
    // 2026-12-19 es sábado. 22:00 ART = 01:00Z del domingo.
    expect(proximaFecha(sab, new Date('2026-12-20T01:00:00Z'))).toEqual({ anio: 2026, mes: 12, dia: 19 })
    expect(proximaFecha(sab, new Date('2026-12-20T01:01:00Z'))).toEqual({ anio: 2026, mes: 12, dia: 26 })
    expect(proximaFecha(sab, new Date('2026-12-18T13:00:00Z'))).toEqual({ anio: 2026, mes: 12, dia: 19 })
  })
  it('indicadores sin denominador muestran «Sin datos», no 0', () => {
    expect(porcentaje(0, 0).texto).toBe('Sin datos')
    expect(promedio([]).texto).toBe('Sin datos')
    expect(porcentaje(0, 4).texto).toBe('0 %')
  })
})

describe('conciliación', () => {
  it('los totales reconstruidos desde eventos coinciden con ficha y exportación', () => {
    let s = crearSemilla()
    s = inscribir(s, 'CMD-C1', { email: 'c1@example.com' }).estado
    s = ejecutar(s, { id: 'CMD-C2', tipo: 'archivar', actor: 'ACT-REC', revisionEsperada: s.revision, datos: { inscripcionId: 'INS-0002' } }, reloj).estado
    const c = conciliar(s, filasExportacion(s))
    expect(c.coincide).toBe(true)
    expect(c.totalFicha).toBe(5)
    expect(c.importeFicha).toBe(c.importeEventos)
    expect(aCSV(filasExportacion(s)).split('\n')).toHaveLength(6)
  })
  it('una copia migrada desde v1 documenta la diferencia en vez de mostrar cero', () => {
    const s = crearSemilla()
    const r = interpretarCopia(JSON.stringify({ schemaVersion: 1, config: s.config, entidades: s.entidades }))
    const c = conciliar(r.estado, filasExportacion(r.estado))
    expect(c.coincide).toBe(false)
    expect(c.notas[0]).toMatch(/copia v1/)
  })
})
