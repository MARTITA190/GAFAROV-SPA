import {
  buscarFranja, buscarInscripcion, buscarRitual, cola, huella, normalizarDatosInscripcion,
  pideSector, posicion, siguienteId, siguienteIdInscripcion, validarInscripcion,
} from './reglas.js'

// Motor de comandos. Función pura: recibe estado y comando, devuelve el nuevo estado o un rechazo.
// Nunca modifica el estado recibido. La persistencia la hace quien llama.

export class Rechazo extends Error {
  constructor(codigo, mensaje, extra = {}) {
    super(mensaje)
    this.codigo = codigo
    Object.assign(this, extra)
  }
}

const ENTIDAD = { inscribir: 'inscripcion', archivar: 'inscripcion', proponerCambio: 'propuesta', decidirPropuesta: 'propuesta' }

function actorDe(estado, id) {
  const a = estado.entidades.actores.find((x) => x.id === id)
  if (!a) throw new Rechazo('ACTOR', 'El perfil de prueba elegido no existe.')
  return a
}
const exigirEquipo = (actor) => {
  if (actor.rol !== 'equipo') throw new Rechazo('PERMISO', 'Esta acción es para el perfil del equipo del spa.')
}

function normalizarDatos(tipo, datos) {
  if (tipo === 'inscribir') return { ...normalizarDatosInscripcion(datos), catalogoVersion: datos.catalogoVersion }
  return datos
}

const instantanea = (i) => ({
  ritualId: i.ritualId, franjaId: i.franjaId, sector: i.sector, nombre: i.nombre, archivada: i.archivada, version: i.version,
})

const MANEJADORES = {
  inscribir(estado, datos, ctx) {
    if (datos.catalogoVersion !== estado.config.catalogoVersion)
      throw new Rechazo('CATALOGO', 'El catálogo cambió mientras completabas el formulario. Revisá los datos y confirmá de nuevo.')
    const v = validarInscripcion(estado, datos)
    if (!v.valido) throw new Rechazo('VALIDACION', v.general[0] || 'Revisá los campos marcados.', { campos: v.campos, general: v.general })
    const ritual = buscarRitual(estado, v.datos.ritualId)
    const id = siguienteIdInscripcion(estado)
    const nueva = {
      id, ...v.datos, sector: pideSector(ritual) ? v.datos.sector : null,
      estado: 'En espera', archivada: false, llegada: ctx.revision, version: 1,
      creadaEn: ctx.instante, actualizadaEn: ctx.instante, comandoId: ctx.comandoId,
      catalogoVersion: estado.config.catalogoVersion,
      importeReferenciaUSD: ritual.precioUSD, // precio congelado al confirmar
    }
    const entidades = { ...estado.entidades, inscripciones: [...estado.entidades.inscripciones, nueva] }
    const parcial = { ...estado, entidades }
    const resultado = {
      inscripcionId: id, posicion: posicion(parcial, id),
      largo: cola(parcial, nueva.ritualId, nueva.franjaId).length, importeReferenciaUSD: nueva.importeReferenciaUSD,
    }
    return {
      entidades, resultado,
      eventos: [{ tipo: 'InscripcionCreada', entidad: 'inscripcion', entidadId: id, estadoAnterior: null,
        estadoNuevo: { ...instantanea(nueva), estado: 'En espera', importeReferenciaUSD: nueva.importeReferenciaUSD },
        efecto: `Entra en la posición ${resultado.posicion} de la lista` }],
    }
  },

  archivar(estado, datos, ctx) {
    exigirEquipo(ctx.actor)
    const ins = buscarInscripcion(estado, datos.inscripcionId)
    if (!ins) throw new Rechazo('REFERENCIA', 'La inscripción no existe.')
    if (ins.archivada) throw new Rechazo('ESTADO', 'La inscripción ya estaba archivada.')
    const nueva = { ...ins, archivada: true, version: ins.version + 1, actualizadaEn: ctx.instante }
    const entidades = { ...estado.entidades, inscripciones: estado.entidades.inscripciones.map((i) => (i.id === ins.id ? nueva : i)) }
    return {
      entidades, resultado: { inscripcionId: ins.id },
      eventos: [{ tipo: 'InscripcionArchivada', entidad: 'inscripcion', entidadId: ins.id,
        estadoAnterior: instantanea(ins), estadoNuevo: instantanea(nueva), efecto: 'Sale de la lista activa; se conserva su historial', motivo: String(datos.motivo ?? '').trim() || null }],
    }
  },

  proponerCambio(estado, datos, ctx) {
    exigirEquipo(ctx.actor)
    const ins = buscarInscripcion(estado, datos.inscripcionId)
    if (!ins) throw new Rechazo('REFERENCIA', 'La inscripción no existe.')
    if (ins.archivada) throw new Rechazo('ESTADO', 'No se puede proponer un cambio sobre una inscripción archivada.')
    if (datos.versionPartida !== ins.version)
      throw new Rechazo('CONFLICTO_VERSION', `La inscripción cambió (versión ${ins.version}). Actualizá los datos antes de proponer.`)
    const cambios = Object.fromEntries(Object.entries(datos.cambios || {}).filter(([k, v]) => ['franjaId', 'sector', 'nombre'].includes(k) && v !== undefined && v !== ins[k]))
    if (!Object.keys(cambios).length) throw new Rechazo('VALIDACION', 'La propuesta no cambia nada.')
    if (!String(datos.motivo ?? '').trim()) throw new Rechazo('VALIDACION', 'Contá el motivo del cambio.', { campos: { motivo: 'Falta el motivo.' } })
    const v = validarInscripcion(estado, { ...ins, ...cambios }, { excluirId: ins.id })
    if (!v.valido) throw new Rechazo('VALIDACION', v.general[0] || Object.values(v.campos)[0], { campos: v.campos })
    const id = siguienteId(estado.entidades.propuestas, 'PROP')
    const prop = { id, inscripcionId: ins.id, versionPartida: ins.version, cambios, motivo: datos.motivo.trim(),
      creador: ctx.actor.id, creadaEn: ctx.instante, estado: 'pendiente', decisor: null, decididaEn: null, motivoDecision: null }
    return {
      entidades: { ...estado.entidades, propuestas: [...estado.entidades.propuestas, prop] },
      resultado: { propuestaId: id },
      eventos: [{ tipo: 'PropuestaCreada', entidad: 'propuesta', entidadId: id, estadoAnterior: null,
        estadoNuevo: { estado: 'pendiente', cambios }, efecto: `Propuesta sobre ${ins.id}, sin cambiar la lista`, motivo: prop.motivo }],
    }
  },

  decidirPropuesta(estado, datos, ctx) {
    exigirEquipo(ctx.actor)
    const prop = estado.entidades.propuestas.find((p) => p.id === datos.propuestaId)
    if (!prop) throw new Rechazo('REFERENCIA', 'La propuesta no existe.')
    if (prop.estado !== 'pendiente') throw new Rechazo('ESTADO', `La propuesta ya fue ${prop.estado}.`)
    if (prop.creador === ctx.actor.id) throw new Rechazo('PERMISO', 'Quien crea una propuesta no puede decidirla. Cambiá de perfil.')
    if (!['aprobada', 'rechazada'].includes(datos.decision)) throw new Rechazo('VALIDACION', 'Decisión inválida.')
    const decidida = { ...prop, estado: datos.decision, decisor: ctx.actor.id, decididaEn: ctx.instante, motivoDecision: String(datos.motivo ?? '').trim() || null }
    let entidades = { ...estado.entidades, propuestas: estado.entidades.propuestas.map((p) => (p.id === prop.id ? decidida : p)) }
    const eventos = [{ tipo: 'PropuestaDecidida', entidad: 'propuesta', entidadId: prop.id, estadoAnterior: { estado: 'pendiente' },
      estadoNuevo: { estado: datos.decision, decisor: ctx.actor.id }, efecto: datos.decision === 'aprobada' ? 'Se aplica un ajuste vinculado' : 'Sin cambios en la lista', motivo: decidida.motivoDecision }]
    let resultado = { propuestaId: prop.id, decision: datos.decision }
    if (datos.decision === 'aprobada') {
      const ins = buscarInscripcion(estado, prop.inscripcionId)
      if (!ins || ins.archivada) throw new Rechazo('ESTADO', 'La inscripción ya no está activa.')
      if (ins.version !== prop.versionPartida)
        throw new Rechazo('CONFLICTO_VERSION', `La inscripción pasó de la versión ${prop.versionPartida} a la ${ins.version}. Rechazá esta propuesta y creá una nueva.`)
      const v = validarInscripcion(estado, { ...ins, ...prop.cambios }, { excluirId: ins.id })
      if (!v.valido) throw new Rechazo('VALIDACION', v.general[0] || Object.values(v.campos)[0], { campos: v.campos })
      const cambiaCola = prop.cambios.franjaId && prop.cambios.franjaId !== ins.franjaId
      const nueva = { ...ins, ...prop.cambios, version: ins.version + 1, actualizadaEn: ctx.instante,
        llegada: cambiaCola ? ctx.revision : ins.llegada } // en la cola de destino entra última; las demás no se renumeran
      entidades = { ...entidades, inscripciones: entidades.inscripciones.map((i) => (i.id === ins.id ? nueva : i)) }
      const pos = posicion({ ...estado, entidades }, ins.id)
      eventos.push({ tipo: cambiaCola ? 'InscripcionMovida' : 'DatosCorregidos', entidad: 'inscripcion', entidadId: ins.id,
        estadoAnterior: instantanea(ins), estadoNuevo: instantanea(nueva), propuestaId: prop.id,
        efecto: cambiaCola ? `Pasa a ${buscarFranja(estado, nueva.franjaId).etiqueta}, posición ${pos}` : 'Datos corregidos, misma posición',
        motivo: prop.motivo })
      resultado = { ...resultado, inscripcionId: ins.id, posicion: pos }
    }
    return { entidades, eventos, resultado }
  },
}

/**
 * Ejecuta un comando { id, tipo, actor, revisionEsperada, datos }.
 * Devuelve { ok: true, estado, resultado, repetido } o { ok: false, estado (sin cambios), error }.
 */
export function ejecutar(estado, comando, reloj) {
  try {
    const { id, tipo, actor: actorId, revisionEsperada } = comando
    if (!id) throw new Rechazo('VALIDACION', 'Falta el id de la operación.')
    const manejador = MANEJADORES[tipo]
    if (!manejador) throw new Rechazo('VALIDACION', `Tipo de comando desconocido: ${tipo}.`)
    const datos = normalizarDatos(tipo, comando.datos || {})

    // 1) Idempotencia: mismo id y mismos datos → mismo resultado, sin efectos nuevos.
    const previo = estado.comandos.find((c) => c.id === id)
    if (previo) {
      if (previo.tipo === tipo && previo.actor === actorId && huella(previo.datos) === huella(datos) && previo.estado === 'aplicado')
        return { ok: true, estado, resultado: previo.resultado, repetido: true }
      throw new Rechazo('ID_REUTILIZADO', 'Esta operación ya se usó con otros datos. No se guardó nada; revisá y confirmá de nuevo.')
    }
    // 2) Revisión esperada.
    if (revisionEsperada !== estado.revision)
      throw new Rechazo('CONFLICTO_REVISION', `Los datos cambiaron mientras revisabas (revisión ${revisionEsperada} → ${estado.revision}). Revisá otra vez antes de confirmar.`, { revisionActual: estado.revision })
    const actor = actorDe(estado, actorId)
    const instante = reloj.ahora().toISOString()
    const revision = estado.revision + 1
    const { entidades, eventos, resultado } = manejador(estado, datos, { actor, instante, revision, comandoId: id })

    let n = estado.eventos.length
    const nuevosEventos = eventos.map((e) => ({
      id: `EVT-${String(++n).padStart(4, '0')}`, comandoId: id, revision, instante, ...e,
    }))
    const registro = { id, tipo, entidad: ENTIDAD[tipo], actor: actorId, instante, revisionEsperada, datos,
      estado: 'aplicado', revisionResultante: revision, resultado }
    return {
      ok: true, repetido: false, resultado,
      estado: { ...estado, revision, entidades, eventos: [...estado.eventos, ...nuevosEventos], comandos: [...estado.comandos, registro] },
    }
  } catch (e) {
    if (!(e instanceof Rechazo)) throw e
    return { ok: false, estado, error: { codigo: e.codigo, mensaje: e.message, campos: e.campos || {}, general: e.general || [] } }
  }
}
