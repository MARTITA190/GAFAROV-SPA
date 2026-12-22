import { activas, cola } from './reglas.js'

const clave = (r, f) => `${r}|${f}`

// Reconstruye las listas activas solo desde los eventos.
export function reconstruirDesdeEventos(estado) {
  const ins = new Map()
  for (const ev of estado.eventos) {
    if (ev.entidad !== 'inscripcion') continue
    if (ev.tipo === 'InscripcionCreada') ins.set(ev.entidadId, { ...ev.estadoNuevo })
    else if (ins.has(ev.entidadId)) ins.set(ev.entidadId, { ...ins.get(ev.entidadId), ...ev.estadoNuevo })
  }
  const colas = new Map()
  let importe = 0
  for (const [id, i] of ins) {
    if (i.archivada) continue
    const k = clave(i.ritualId, i.franjaId)
    colas.set(k, [...(colas.get(k) || []), id])
    importe += i.importeReferenciaUSD || 0
  }
  return { colas, total: [...colas.values()].reduce((a, l) => a + l.length, 0), importe }
}

// Compara eventos, ficha (entidades) y exportación. Documenta diferencias, nunca las oculta.
export function conciliar(estado, filasExportadas) {
  const desdeEventos = reconstruirDesdeEventos(estado)
  const filas = []
  for (const r of estado.entidades.rituales)
    for (const f of estado.entidades.franjas) {
      const k = clave(r.id, f.id)
      const ficha = cola(estado, r.id, f.id).length
      const eventos = (desdeEventos.colas.get(k) || []).length
      const exportadas = filasExportadas ? filasExportadas.filter((x) => x.ritualId === r.id && x.franjaId === f.id && !x.archivada).length : ficha
      if (ficha || eventos || exportadas)
        filas.push({ ritualId: r.id, franjaId: f.id, ficha, eventos, exportadas, coincide: ficha === eventos && ficha === exportadas,
          diferencia: ficha - eventos })
    }
  const importeFicha = activas(estado).reduce((a, i) => a + (i.importeReferenciaUSD || 0), 0)
  const sinEventos = activas(estado).filter((i) => !estado.eventos.some((e) => e.entidadId === i.id && e.tipo === 'InscripcionCreada'))
  // Comandos y eventos: cada comando aplicado tiene al menos un evento con su revisión; los rechazados, ninguno.
  const aplicados = estado.comandos.filter((c) => c.estado === 'aplicado')
  const rechazados = estado.comandos.filter((c) => c.estado !== 'aplicado')
  const aplicadosSinEvento = aplicados.filter((c) => !estado.eventos.some((e) => e.comandoId === c.id && e.revision === c.revisionResultante)).map((c) => c.id)
  const rechazadosConEvento = rechazados.filter((c) => estado.eventos.some((e) => e.comandoId === c.id)).map((c) => c.id)
  const eventosHuerfanos = estado.eventos.filter((e) => !aplicados.some((c) => c.id === e.comandoId)).map((e) => e.id)
  const revisiones = aplicados.map((c) => c.revisionResultante).sort((a, b) => a - b)
  const consecutivas = revisiones.every((r, i) => i === 0 || r === revisiones[i - 1] + 1)
  const comandos = {
    aplicados: aplicados.length, rechazados: rechazados.length, eventos: estado.eventos.length,
    aplicadosSinEvento, rechazadosConEvento, eventosHuerfanos, revisionesConsecutivas: consecutivas,
    coincide: !aplicadosSinEvento.length && !rechazadosConEvento.length && !eventosHuerfanos.length && consecutivas,
  }
  return {
    filas, comandos,
    totalFicha: activas(estado).length,
    totalEventos: desdeEventos.total,
    importeFicha, importeEventos: desdeEventos.importe,
    coincide: filas.every((f) => f.coincide) && importeFicha === desdeEventos.importe && comandos.coincide,
    notas: sinEventos.length
      ? [`${sinEventos.length} inscripción(es) no tienen evento de origen (${sinEventos.map((i) => i.id).join(', ')}): vienen de una copia v1 migrada, que no traía eventos. La diferencia se muestra tal cual.`]
      : [],
  }
}
