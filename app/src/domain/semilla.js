import { ACTORES, CATALOGO_VERSION, FRANJAS, RITUALES, TOPE_LISTA, ZONA_HORARIA } from './catalogo.js'
import { ejecutar } from './motor.js'
import { relojFijo } from './reloj.js'
import SEMILLA from './semilla.json' with { type: 'json' }

export const SCHEMA_VERSION = 2

export function estadoVacio() {
  return {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    config: { catalogoVersion: CATALOGO_VERSION, topeLista: TOPE_LISTA, zonaHoraria: ZONA_HORARIA, moneda: 'USD' },
    entidades: {
      rituales: RITUALES.map((r) => ({ ...r })),
      franjas: FRANJAS.map((f) => ({ ...f })),
      actores: ACTORES.map((a) => ({ ...a })),
      inscripciones: [],
      propuestas: [],
    },
    eventos: [],
    comandos: [],
  }
}

// Semilla fija (semilla.json): instantánea ya resuelta. Al cargar se copia tal cual; ningún comando se vuelve a ejecutar,
// así que los correlativos (INS-0001…0005, EVT-0001…0005) y los cupos quedan como estaban.
export function crearSemilla() {
  return structuredClone(SEMILLA)
}

// Antecedentes: 5 comandos aplicados con revisiones 1..5 y 1 rechazado sin evento.
// Solo para pruebas y para regenerar semilla.json: comprueba que los antecedentes explican el estado inicial.
const ANTECEDENTES = [
  ['CMD-S001', '2026-12-01T13:10:00Z', 'ACT-REC', { ritualId: 'RIT-04', franjaId: 'FRA-SAB', sector: 'femenino', nombre: 'Valentina Ríos', email: 'valentina.rios@example.com' }],
  ['CMD-S002', '2026-12-02T15:42:00Z', 'ACT-REC', { ritualId: 'RIT-04', franjaId: 'FRA-SAB', sector: 'femenino', nombre: 'Carla Méndez', email: 'carla.mendez@example.com' }],
  ['CMD-S003', '2026-12-03T18:05:00Z', 'ACT-WEB', { ritualId: 'RIT-02', franjaId: 'FRA-JUE', sector: 'masculino', nombre: 'Tomás Ibarra', email: 'tomas.ibarra@example.com' }],
  ['CMD-S004', '2026-12-05T12:30:00Z', 'ACT-WEB', { ritualId: 'RIT-04', franjaId: 'FRA-SAB', sector: 'femenino', nombre: 'Julieta Sosa', email: 'julieta.sosa@example.com' }],
  ['CMD-S005', '2026-12-06T20:15:00Z', 'ACT-WEB', { ritualId: 'RIT-05', franjaId: 'FRA-DOM', nombre: 'Lucas Ferreyra', email: 'lucas.ferreyra@example.com' }],
]

export function reconstruirSemilla() {
  let estado = estadoVacio()
  for (const [id, instante, actor, datos] of ANTECEDENTES) {
    const r = ejecutar(estado, { id, tipo: 'inscribir', actor, revisionEsperada: estado.revision, datos: { ...datos, catalogoVersion: CATALOGO_VERSION } }, relojFijo(instante))
    if (!r.ok) throw new Error(`Semilla inválida en ${id}: ${r.error.mensaje}`)
    estado = r.estado
  }
  // Comando rechazado (email repetido en la misma cola): queda registrado, sin evento de dominio.
  estado.comandos.push({
    id: 'CMD-S006', tipo: 'inscribir', entidad: 'inscripcion', actor: 'ACT-WEB', instante: '2026-12-07T11:00:00Z',
    revisionEsperada: 5, estado: 'rechazado', revisionResultante: null, resultado: null,
    motivoRechazo: 'Este email ya está anotado en Tradiciones rusas · Sábado tarde.',
    datos: { ritualId: 'RIT-04', franjaId: 'FRA-SAB', sector: 'femenino', nombre: 'Carla Mendez', email: 'carla.mendez@example.com', catalogoVersion: CATALOGO_VERSION },
  })
  // Dos propuestas sobre registros existentes, creadas y revisadas por actores distintos. No tocan la lista.
  estado.entidades.propuestas = [
    { id: 'PROP-0001', inscripcionId: 'INS-0003', versionPartida: 1, cambios: { franjaId: 'FRA-DOM' },
      motivo: 'Tomás avisó que los jueves trabaja hasta tarde.', creador: 'ACT-REC', creadaEn: '2026-12-08T14:00:00Z',
      estado: 'pendiente', decisor: null, decididaEn: null, motivoDecision: null, origen: 'semilla' },
    { id: 'PROP-0002', inscripcionId: 'INS-0002', versionPartida: 1, cambios: { nombre: 'Carla Mendez' },
      motivo: 'Quitar la tilde del apellido, según un mensaje.', creador: 'ACT-REC', creadaEn: '2026-12-07T11:30:00Z',
      estado: 'rechazada', decisor: 'ACT-COO', decididaEn: '2026-12-07T16:00:00Z',
      motivoDecision: 'El documento de la clienta lleva tilde. Se mantiene el dato original.', origen: 'semilla' },
  ]
  return estado
}
