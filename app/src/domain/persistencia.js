import { SCHEMA_VERSION } from './semilla.js'

// Única clave propia y estable. Nunca se usa localStorage.clear() ni se tocan otras claves.
export const CLAVE_ESTADO = 'gafarov_spa'

const leerCrudo = (storage) => {
  try {
    const o = JSON.parse(storage.getItem(CLAVE_ESTADO))
    return o && typeof o === 'object' ? o : null
  } catch {
    return null
  }
}

/**
 * Adaptador de guardado sobre localStorage (o cualquier Storage) con una sola clave.
 * Guarda la instantánea de dominio { schemaVersion, revision, config, entidades, eventos, comandos }
 * y, aparte del dominio, el borrador del formulario en el campo `borrador`.
 */
export function crearAdaptador(storage) {
  return {
    leer: () => storage.getItem(CLAVE_ESTADO),
    // Guardar el dominio conserva el borrador que hubiera.
    guardar: (estado) => {
      const borrador = leerCrudo(storage)?.borrador
      storage.setItem(CLAVE_ESTADO, JSON.stringify(borrador ? { ...estado, borrador } : estado))
    },
    // El borrador se escribe sobre la copia guardada vigente, sin pisar el dominio con uno viejo.
    // Si no hay una copia válida guardada, no escribe nada.
    leerBorrador: () => {
      const b = leerCrudo(storage)?.borrador
      return b && b.id && b.campos ? b : null
    },
    guardarBorrador: (borrador) => {
      const actual = leerCrudo(storage)
      if (!actual || actual.schemaVersion !== SCHEMA_VERSION) return false
      try {
        storage.setItem(CLAVE_ESTADO, JSON.stringify({ ...actual, borrador }))
        return true
      } catch {
        return false
      }
    },
    borrarBorrador: () => {
      const actual = leerCrudo(storage)
      if (!actual?.borrador) return true
      const { borrador: _b, ...resto } = actual
      try {
        storage.setItem(CLAVE_ESTADO, JSON.stringify(resto))
        return true
      } catch {
        return false
      }
    },
  }
}

// Validación completa de una copia v2. Devuelve la lista de problemas (vacía = válida).
export function validarEstado(e) {
  const errores = []
  if (!e || typeof e !== 'object') return ['La copia no es un objeto.']
  if (e.schemaVersion !== SCHEMA_VERSION) return [`Versión de esquema desconocida: ${e.schemaVersion}.`]
  if (!Number.isInteger(e.revision) || e.revision < 0) errores.push('Falta la revisión.')
  if (!e.config || !e.config.catalogoVersion || !e.config.topeLista) errores.push('Falta la configuración.')
  const ent = e.entidades
  const listas = ['rituales', 'franjas', 'actores', 'inscripciones', 'propuestas']
  if (!ent || listas.some((k) => !Array.isArray(ent[k]))) return [...errores, 'Faltan entidades: la copia está truncada.']
  if (!Array.isArray(e.eventos) || !Array.isArray(e.comandos)) return [...errores, 'Faltan eventos o comandos: la copia está truncada.']
  for (const k of [...listas]) {
    const ids = ent[k].map((x) => x?.id)
    if (ids.some((id) => !id)) errores.push(`Hay registros sin id en ${k}.`)
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
    if (dup.length) errores.push(`Ids duplicados en ${k}: ${[...new Set(dup)].join(', ')}.`)
  }
  for (const [k, lista] of [['eventos', e.eventos], ['comandos', e.comandos]]) {
    const ids = lista.map((x) => x?.id)
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
    if (dup.length) errores.push(`Ids duplicados en ${k}: ${[...new Set(dup)].join(', ')}.`)
  }
  const existe = (k, id) => ent[k].some((x) => x.id === id)
  for (const i of ent.inscripciones) {
    if (!existe('rituales', i.ritualId)) errores.push(`${i.id} apunta a un ritual inexistente (${i.ritualId}).`)
    if (!existe('franjas', i.franjaId)) errores.push(`${i.id} apunta a una franja inexistente (${i.franjaId}).`)
  }
  for (const p of ent.propuestas) {
    if (!existe('inscripciones', p.inscripcionId)) errores.push(`${p.id} apunta a una inscripción inexistente (${p.inscripcionId}).`)
    if (!existe('actores', p.creador)) errores.push(`${p.id} tiene un creador inexistente.`)
    if (p.decisor && !existe('actores', p.decisor)) errores.push(`${p.id} tiene un decisor inexistente.`)
  }
  const cmdIds = new Set(e.comandos.map((c) => c.id))
  for (const ev of e.eventos) if (!cmdIds.has(ev.comandoId)) errores.push(`${ev.id} apunta a un comando inexistente.`)
  const aplicados = e.comandos.filter((c) => c.estado === 'aplicado').map((c) => c.revisionResultante).sort((a, b) => a - b)
  if (aplicados.some((r, i) => i > 0 && r === aplicados[i - 1])) errores.push('Hay comandos aplicados con la misma revisión.')
  if (aplicados.length && aplicados[aplicados.length - 1] > e.revision) errores.push('Un comando es posterior a la revisión de la copia.')
  return errores
}

// v1 → v2: agrega revision 1, eventos y comandos vacíos. Preserva ids y cantidades.
export function migrarV1aV2(v1) {
  const ent = v1.entidades || {}
  return {
    schemaVersion: 2,
    revision: 1,
    config: v1.config,
    entidades: {
      ...ent,
      propuestas: ent.propuestas ?? [],
      inscripciones: (ent.inscripciones ?? []).map((i, n) => ({ ...i, llegada: i.llegada ?? 0, version: i.version ?? 1, _orden: n })),
    },
    eventos: [],
    comandos: [],
  }
}

/**
 * Interpreta un texto de copia (v1 o v2). No toca el almacenamiento.
 * Devuelve { ok, estado, migrada } o { ok: false, errores }. Nunca devuelve un estado parcial.
 */
export function interpretarCopia(texto) {
  let crudo
  try {
    crudo = JSON.parse(texto)
  } catch {
    return { ok: false, errores: ['La copia está truncada o no es JSON válido.'] }
  }
  if (!crudo || typeof crudo !== 'object') return { ok: false, errores: ['La copia no es un objeto.'] }
  // El borrador no es parte del dominio: no se valida ni se restaura.
  const { borrador: _borrador, ...dominio } = crudo
  crudo = dominio
  let candidato = crudo
  let migrada = false
  if (crudo?.schemaVersion === 1) {
    if (Array.isArray(crudo.eventos) || Array.isArray(crudo.comandos))
      return { ok: false, errores: ['Una copia v1 no trae eventos ni comandos.'] }
    candidato = migrarV1aV2(crudo)
    // En v1 el orden de llegada es el orden del arreglo: se respeta.
    candidato.entidades.inscripciones = candidato.entidades.inscripciones.map(({ _orden, ...i }) => ({ ...i, llegada: i.llegada || _orden + 1 }))
    migrada = true
  }
  const errores = validarEstado(candidato)
  if (errores.length) return { ok: false, errores }
  return { ok: true, estado: candidato, migrada }
}

/**
 * Carga inicial: la semilla solo se usa si la clave propia no existe.
 * Una copia guardada inválida NO se reemplaza ni se re-siembra automáticamente.
 */
export function cargarInicial(adaptador, crearSemilla) {
  const texto = adaptador.leer()
  if (texto === null) {
    const semilla = crearSemilla()
    try {
      adaptador.guardar(semilla)
      return { ok: true, estado: semilla, sembrada: true }
    } catch (err) {
      return { ok: true, estado: semilla, sembrada: true, avisoGuardado: String(err.message || err) }
    }
  }
  const r = interpretarCopia(texto)
  if (!r.ok) return { ok: false, errores: r.errores, textoOriginal: texto }
  if (r.migrada) {
    // Se valida completa antes de reemplazar la copia anterior.
    adaptador.guardar(r.estado)
  }
  return { ok: true, estado: r.estado, migrada: r.migrada }
}

// Restaurar una copia ya validada: reemplaza la clave propia completa (también descarta el borrador).
export function reemplazar(storage, estado) {
  storage.setItem(CLAVE_ESTADO, JSON.stringify(estado))
}

// Reiniciar la demo: borra solo la clave propia. Nunca localStorage.clear().
// En la próxima carga, como la clave no existe, se vuelve a cargar la semilla.
export function reiniciar(storage) {
  storage.removeItem(CLAVE_ESTADO)
}

/**
 * Confirma un resultado del motor: persiste una vez y recién después lo da por bueno.
 * Si el guardado falla, devuelve el estado anterior intacto.
 */
export function persistir(adaptador, anterior, resultado) {
  if (!resultado.ok || resultado.repetido) return { ...resultado, guardado: false, estado: resultado.ok ? resultado.estado : anterior }
  try {
    adaptador.guardar(resultado.estado)
    return { ...resultado, guardado: true }
  } catch (err) {
    return { ok: false, estado: anterior, error: { codigo: 'GUARDADO', mensaje: 'No pudimos guardar en este navegador. No se cambió nada: tus datos siguen en el formulario y podés reintentar.', detalle: String(err.message || err) } }
  }
}
