import { describe, expect, it } from 'vitest'
import { CATALOGO_VERSION } from './catalogo.js'
import { ejecutar } from './motor.js'
import { CLAVE_ESTADO, cargarInicial, crearAdaptador, interpretarCopia, persistir, reemplazar } from './persistencia.js'
import { relojFijo } from './reloj.js'
import { crearSemilla } from './semilla.js'

const reloj = relojFijo('2026-12-18T13:00:00Z')
// Storage de prueba sin clear(): si el código lo llamara, la prueba fallaría.
function memoria(inicial = {}) {
  const m = new Map(Object.entries(inicial))
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
const borrador = { id: 'BOR-1', catalogoVersion: CATALOGO_VERSION, actualizadoEn: '2026-12-18T12:00:00Z', comandoId: 'CMD-X',
  campos: { ritualId: 'RIT-04', franjaId: 'FRA-SAB', sector: 'femenino', nombre: 'Ana', email: 'ana@example.com' } }
const comando = (rev) => ({ id: 'CMD-X', tipo: 'inscribir', actor: 'ACT-WEB', revisionEsperada: rev, datos: { ...borrador.campos, catalogoVersion: CATALOGO_VERSION } })

describe('clave propia', () => {
  it('usa una única clave estable «gafarov_spa» y no toca otras claves', () => {
    expect(CLAVE_ESTADO).toBe('gafarov_spa')
    const st = memoria({ 'otra-app': 'no tocar' })
    const a = crearAdaptador(st)
    const { estado } = cargarInicial(a, crearSemilla)
    a.guardarBorrador(borrador)
    persistir(a, estado, ejecutar(estado, comando(5), reloj))
    a.borrarBorrador()
    expect([...st.m.keys()].sort()).toEqual(['gafarov_spa', 'otra-app'])
    expect(st.getItem('otra-app')).toBe('no tocar')
  })
  it('la instantánea tiene schemaVersion, revision, entidades, eventos y comandos', () => {
    const st = memoria()
    cargarInicial(crearAdaptador(st), crearSemilla)
    const g = JSON.parse(st.getItem('gafarov_spa'))
    expect(Object.keys(g)).toEqual(expect.arrayContaining(['schemaVersion', 'revision', 'entidades', 'eventos', 'comandos']))
    expect(g.schemaVersion).toBe(2)
  })
})

describe('borrador dentro de la misma clave', () => {
  it('guardar el dominio conserva el borrador; el borrador no cambia la revisión ni ocupa lugar', () => {
    const st = memoria()
    const a = crearAdaptador(st)
    const { estado } = cargarInicial(a, crearSemilla)
    expect(a.guardarBorrador(borrador)).toBe(true)
    const r = interpretarCopia(st.getItem('gafarov_spa'))
    expect(r.estado.revision).toBe(5)
    expect(r.estado.borrador).toBeUndefined()
    expect(r.estado.entidades.inscripciones).toHaveLength(5)
    const otro = ejecutar(estado, { ...comando(5), id: 'CMD-OTRO', datos: { ...comando(5).datos, email: 'otro@example.com' } }, reloj)
    persistir(a, estado, otro)
    expect(a.leerBorrador()).toEqual(borrador)
  })
  it('si setItem falla, quedan el estado anterior, el borrador y el mismo id para reintentar una sola vez', () => {
    const st = memoria()
    const a = crearAdaptador(st)
    const { estado } = cargarInicial(a, crearSemilla)
    a.guardarBorrador(borrador)
    const antes = st.getItem('gafarov_spa')
    const roto = { ...a, guardar: () => { throw new DOMException('Cuota excedida', 'QuotaExceededError') } }
    const f = persistir(roto, estado, ejecutar(estado, comando(5), reloj))
    expect(f.ok).toBe(false)
    expect(f.estado).toBe(estado)
    expect(st.getItem('gafarov_spa')).toBe(antes)
    expect(a.leerBorrador().comandoId).toBe('CMD-X')
    const ok = persistir(a, estado, ejecutar(estado, comando(5), reloj))
    const rep = persistir(a, ok.estado, ejecutar(ok.estado, comando(5), reloj))
    expect(rep.resultado).toEqual(ok.resultado)
    const g = JSON.parse(st.getItem('gafarov_spa'))
    expect(g.comandos.filter((c) => c.id === 'CMD-X')).toHaveLength(1)
    expect(g.entidades.inscripciones).toHaveLength(6)
  })
  it('con una copia dañada no escribe el borrador', () => {
    const st = memoria({ gafarov_spa: '{"schemaVersion":2,' })
    expect(crearAdaptador(st).guardarBorrador(borrador)).toBe(false)
    expect(st.getItem('gafarov_spa')).toBe('{"schemaVersion":2,')
  })
})

describe('migración y restauración', () => {
  const v1 = () => { const s = crearSemilla(); return { schemaVersion: 1, config: s.config, entidades: s.entidades } }
  it('una copia v1 guardada en la clave se migra al cargar, validada antes de reemplazar, sin re-sembrar', () => {
    const copia = v1()
    const st = memoria({ gafarov_spa: JSON.stringify(copia) })
    const r = cargarInicial(crearAdaptador(st), () => { throw new Error('no debe sembrar') })
    expect(r.migrada).toBe(true)
    const g = JSON.parse(st.getItem('gafarov_spa'))
    expect(g).toMatchObject({ schemaVersion: 2, revision: 1, eventos: [], comandos: [] })
    expect(g.entidades.inscripciones.map((i) => i.id)).toEqual(copia.entidades.inscripciones.map((i) => i.id))
    expect(g.entidades.propuestas).toHaveLength(copia.entidades.propuestas.length)
  })
  it('una copia v1 inválida guardada no se migra, no se reemplaza y no se re-siembra', () => {
    const mala = v1()
    mala.entidades.propuestas[0].inscripcionId = 'INS-9999'
    const texto = JSON.stringify(mala)
    const st = memoria({ gafarov_spa: texto })
    const r = cargarInicial(crearAdaptador(st), () => { throw new Error('no debe sembrar') })
    expect(r.ok).toBe(false)
    expect(r.errores.join()).toMatch(/inexistente/)
    expect(st.getItem('gafarov_spa')).toBe(texto)
  })
  it('restaurar reemplaza solo la clave propia', () => {
    const st = memoria({ 'otra-app': 'x' })
    const a = crearAdaptador(st)
    cargarInicial(a, crearSemilla)
    a.guardarBorrador(borrador)
    const r = interpretarCopia(JSON.stringify(v1()))
    reemplazar(st, r.estado)
    expect([...st.m.keys()].sort()).toEqual(['gafarov_spa', 'otra-app'])
    expect(JSON.parse(st.getItem('gafarov_spa')).revision).toBe(1)
  })
})

describe('reinicio', () => {
  it('borra solo la clave propia y la próxima carga vuelve a la semilla', async () => {
    const { reiniciar } = await import('./persistencia.js')
    const st = memoria({ 'otra-app': 'no tocar' })
    const a = crearAdaptador(st)
    const { estado } = cargarInicial(a, crearSemilla)
    persistir(a, estado, ejecutar(estado, comando(5), reloj))
    expect(JSON.parse(st.getItem('gafarov_spa')).revision).toBe(6)
    reiniciar(st)
    expect(st.getItem('gafarov_spa')).toBeNull()
    expect(st.getItem('otra-app')).toBe('no tocar')
    const r = cargarInicial(a, crearSemilla)
    expect(r.sembrada).toBe(true)
    expect(r.estado.revision).toBe(5)
  })
})
