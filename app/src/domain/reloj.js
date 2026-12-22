import { HORARIO, ZONA_HORARIA } from './catalogo.js'

export const relojSistema = { ahora: () => new Date() }
export const relojFijo = (iso) => ({ ahora: () => new Date(iso) })

const DIAS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

// Partes de fecha y hora en la zona configurada (no en la del navegador).
export function partesEnZona(fecha, zona = ZONA_HORARIA) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: zona, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  const p = Object.fromEntries(f.formatToParts(fecha).map((x) => [x.type, x.value]))
  return { dia: DIAS[p.weekday], anio: +p.year, mes: +p.month, diaMes: +p.day, hora: +p.hour, minuto: +p.minute }
}

// Próxima fecha de una franja. Límite inclusivo: hasta el cierre (22:00 exactas) del mismo día
// la franja de hoy sigue vigente.
export function proximaFecha(franja, ahora, zona = ZONA_HORARIA) {
  const p = partesEnZona(ahora, zona)
  let delta = (franja.diaSemana - p.dia + 7) % 7
  const minutos = p.hora * 60 + p.minuto
  if (delta === 0 && minutos > HORARIO.cierre * 60) delta = 7
  const base = Date.UTC(p.anio, p.mes - 1, p.diaMes + delta)
  const d = new Date(base)
  return { anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() }
}

export const fechaCorta = ({ dia, mes, anio }) =>
  `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`

export function formatoInstante(iso, zona = ZONA_HORARIA) {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: zona, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))
}

