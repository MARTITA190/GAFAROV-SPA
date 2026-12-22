import { buscarFranja, buscarRitual, posicion } from './reglas.js'

// Filas de exportación según filtros. Misma fuente que la ficha: las entidades confirmadas.
export function filasExportacion(estado, { ritualId = '', franjaId = '', incluirArchivadas = false } = {}) {
  return estado.entidades.inscripciones
    .filter((i) => (!ritualId || i.ritualId === ritualId) && (!franjaId || i.franjaId === franjaId) && (incluirArchivadas || !i.archivada))
    .sort((a, b) => a.ritualId.localeCompare(b.ritualId) || a.franjaId.localeCompare(b.franjaId) || a.llegada - b.llegada)
    .map((i) => ({
      id: i.id, ritualId: i.ritualId, ritual: buscarRitual(estado, i.ritualId)?.nombre, franjaId: i.franjaId,
      franja: buscarFranja(estado, i.franjaId)?.etiqueta, sector: i.sector ?? '', posicion: posicion(estado, i.id) ?? '',
      estado: i.archivada ? 'Archivada' : i.estado, archivada: i.archivada, nombre: i.nombre, email: i.email,
      importeReferenciaUSD: i.importeReferenciaUSD, creadaEn: i.creadaEn,
    }))
}

const COLUMNAS = ['id', 'ritual', 'franja', 'sector', 'posicion', 'estado', 'nombre', 'email', 'importeReferenciaUSD', 'creadaEn']
const celda = (v) => {
  const s = String(v ?? '')
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const aCSV = (filas) => [COLUMNAS.join(','), ...filas.map((f) => COLUMNAS.map((c) => celda(f[c])).join(','))].join('\n')
