// Catálogo comercial y configuración del briefing. Valores en USD de referencia.
export const CATALOGO_VERSION = 'cat-2026-12'
export const ZONA_HORARIA = 'America/Argentina/Buenos_Aires'
export const TOPE_LISTA = 10
export const HORARIO = { apertura: 12, cierre: 22 }

export const RITUALES = [
  { id: 'RIT-01', nombre: 'Vaporización clásica', duracion: 'Hasta 15 minutos', precioUSD: 40, conSector: true },
  { id: 'RIT-02', nombre: 'Vapor aromático grupal', duracion: 'Hasta 15 minutos', precioUSD: 50, conSector: true },
  { id: 'RIT-03', nombre: 'Paraíso de naranja', duracion: 'Hasta 40 minutos', precioUSD: 80, conSector: true },
  { id: 'RIT-04', nombre: 'Tradiciones rusas', duracion: 'Hasta 90 minutos', precioUSD: 120, conSector: true },
  { id: 'RIT-05', nombre: 'Masaje para dos', duracion: '1 hora', precioUSD: 70, conSector: false, paraDos: true },
]

// Franjas de ejemplo del briefing. El briefing no asigna días a cada sector, así que acá no se asignan.
export const FRANJAS = [
  { id: 'FRA-JUE', etiqueta: 'Jueves tarde', diaSemana: 4 },
  { id: 'FRA-VIE', etiqueta: 'Viernes tarde', diaSemana: 5 },
  { id: 'FRA-SAB', etiqueta: 'Sábado tarde', diaSemana: 6 },
  { id: 'FRA-DOM', etiqueta: 'Domingo tarde', diaSemana: 0 },
]

export const SECTORES = [
  { id: 'femenino', etiqueta: 'Sector femenino' },
  { id: 'masculino', etiqueta: 'Sector masculino' },
]

export const ACTORES = [
  { id: 'ACT-WEB', nombre: 'Visitante de la web (prueba)', rol: 'publico' },
  { id: 'ACT-REC', nombre: 'Recepción · Lía (prueba)', rol: 'equipo' },
  { id: 'ACT-COO', nombre: 'Coordinación · Iván (prueba)', rol: 'equipo' },
]
