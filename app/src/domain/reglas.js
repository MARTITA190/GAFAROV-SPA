// Todo lo de este archivo es cálculo derivado: no guarda contadores.

export const normalizarEmail = (e) => String(e ?? '').trim().toLowerCase()
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const buscarRitual = (estado, id) => estado.entidades.rituales.find((r) => r.id === id)
export const buscarFranja = (estado, id) => estado.entidades.franjas.find((f) => f.id === id)
export const buscarInscripcion = (estado, id) => estado.entidades.inscripciones.find((i) => i.id === id)
export const tope = (estado) => estado.config.topeLista

export const activas = (estado) => estado.entidades.inscripciones.filter((i) => !i.archivada)

// Cola de una combinación ritual + franja: orden de llegada (llegada = revisión en que entró a esa cola).
export function cola(estado, ritualId, franjaId) {
  return activas(estado)
    .filter((i) => i.ritualId === ritualId && i.franjaId === franjaId)
    .sort((a, b) => a.llegada - b.llegada)
}

export const largoCola = (estado, ritualId, franjaId) => cola(estado, ritualId, franjaId).length
export const listaCompleta = (estado, ritualId, franjaId) => largoCola(estado, ritualId, franjaId) >= tope(estado)

export function posicion(estado, inscripcionId) {
  const ins = buscarInscripcion(estado, inscripcionId)
  if (!ins || ins.archivada) return null
  return cola(estado, ins.ritualId, ins.franjaId).findIndex((i) => i.id === ins.id) + 1
}

// Correlativo derivado del mayor id existente (archivados incluidos): nunca se reutiliza.
export function siguienteIdInscripcion(estado) {
  const max = estado.entidades.inscripciones.reduce((m, i) => Math.max(m, Number(i.id.split('-')[1])), 0)
  return `INS-${String(max + 1).padStart(4, '0')}`
}
export function siguienteId(lista, prefijo) {
  const max = lista.reduce((m, x) => Math.max(m, Number(String(x.id).split('-').pop()) || 0), 0)
  return `${prefijo}-${String(max + 1).padStart(4, '0')}`
}

export function normalizarDatosInscripcion(d) {
  return {
    ritualId: d.ritualId || '',
    franjaId: d.franjaId || '',
    sector: d.sector || null,
    nombre: String(d.nombre ?? '').trim().replace(/\s+/g, ' '),
    email: normalizarEmail(d.email),
  }
}

// Sector aplicable: solo los rituales con sector lo piden. El ritual para dos no tiene sector.
export const pideSector = (ritual) => Boolean(ritual?.conSector)

// Validación de campos y de reglas de cola. Devuelve { campos: {campo: mensaje}, general: [] }.
export function validarInscripcion(estado, datosCrudos, { excluirId = null } = {}) {
  const d = normalizarDatosInscripcion(datosCrudos)
  const campos = {}
  const general = []
  const ritual = buscarRitual(estado, d.ritualId)
  const franja = buscarFranja(estado, d.franjaId)
  if (!ritual) campos.ritualId = 'Elegí un ritual.'
  if (!franja) campos.franjaId = 'Elegí una franja.'
  if (ritual && pideSector(ritual)) {
    if (!['femenino', 'masculino'].includes(d.sector)) campos.sector = 'Elegí el sector.'
  }
  if (ritual && !pideSector(ritual) && d.sector) campos.sector = 'Este ritual no usa sector.'
  if (d.nombre.length < 2) campos.nombre = 'Escribí tu nombre (al menos 2 letras).'
  if (!EMAIL_RE.test(d.email)) campos.email = 'Escribí un email válido.'
  if (ritual && franja) {
    const enCola = cola(estado, ritual.id, franja.id).filter((i) => i.id !== excluirId)
    if (EMAIL_RE.test(d.email) && enCola.some((i) => i.email === d.email))
      campos.email = `Este email ya está anotado en ${ritual.nombre} · ${franja.etiqueta}.`
    if (enCola.length >= tope(estado)) general.push('Lista completa. Esta combinación ya tiene 10 personas en espera.')
  }
  return { datos: d, campos, general, valido: Object.keys(campos).length === 0 && general.length === 0 }
}

// Posición que recibiría una nueva inscripción (para la revisión).
export const posicionPrevista = (estado, ritualId, franjaId) => largoCola(estado, ritualId, franjaId) + 1

// Huella estable de los datos de un comando, para detectar reintentos.
export function huella(obj) {
  const ordenar = (v) =>
    Array.isArray(v) ? v.map(ordenar)
      : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])])) : v
  return JSON.stringify(ordenar(obj))
}

// Indicador con denominador: nunca muestra 0 % cuando no hay datos aplicables.
export function porcentaje(numerador, denominador) {
  if (!denominador) return { valor: null, texto: 'Sin datos' }
  const valor = Math.round((numerador / denominador) * 1000) / 10
  return { valor, texto: `${valor.toLocaleString('es-AR')} %` }
}
export function promedio(valores) {
  if (!valores.length) return { valor: null, texto: 'Sin datos' }
  const valor = Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 10) / 10
  return { valor, texto: valor.toLocaleString('es-AR') }
}
