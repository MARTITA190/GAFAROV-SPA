import { useMemo, useState } from 'react'
import { conciliar } from '../domain/conciliacion.js'
import { aCSV, filasExportacion } from '../domain/exportar.js'
import { interpretarCopia } from '../domain/persistencia.js'
import { buscarInscripcion, largoCola, pideSector, buscarRitual, porcentaje, promedio } from '../domain/reglas.js'
import { formatoInstante } from '../domain/reloj.js'
import { Aviso, nombreActor, nombreFranja, nombreRitual, usd } from './comunes.jsx'
import { nuevoId } from './useSpa.js'

function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre })
  a.click()
  URL.revokeObjectURL(url)
}

async function copiar(texto, avisar) {
  try {
    await navigator.clipboard.writeText(texto)
    avisar({ tipo: 'ok', texto: 'Copiado al portapapeles.' })
  } catch {
    avisar({ tipo: 'error', texto: 'El navegador no dejó copiar. Probá con el botón de descarga.' })
  }
}

function Bloque({ id, titulo, children, bajada }) {
  return (
    <section aria-labelledby={id} className="tarjeta">
      <h2 id={id} className="text-3xl">{titulo}</h2>
      {bajada && <p className="mt-1 text-sm text-madera-500">{bajada}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

export default function Panel({ spa }) {
  const { estado, despachar } = spa
  const equipo = estado.entidades.actores.filter((a) => a.rol === 'equipo')
  const [actor, setActor] = useState(equipo[0].id)
  const [filtro, setFiltro] = useState({ ritualId: '', franjaId: '', incluirArchivadas: false })
  const [mensaje, setMensaje] = useState(null)

  const ejecutarCmd = (tipo, datos, revisionEsperada, alOk) => {
    const r = despachar({ id: nuevoId('CMD'), tipo, actor, revisionEsperada, datos })
    if (r.ok) { setMensaje({ tipo: 'ok', texto: 'Listo. Guardado en este navegador.' }); alOk?.(r) } else setMensaje({ tipo: 'error', texto: r.error.mensaje })
    return r
  }

  return (
    <main id="contenido" className="mx-auto max-w-5xl space-y-8 px-5 py-10">
      <div>
        <p className="rotulo">Panel del spa</p>
        <h1 className="mt-2 text-4xl sm:text-5xl">Listas de espera</h1>
        <p className="mt-3 max-w-xl text-sm text-madera-700">Demo de una sola sesión de edición, con datos de prueba guardados solo en este navegador. No se sincroniza con otras computadoras ni evita que dos computadoras anoten a la vez. Los perfiles no son cuentas ni permisos reales: solo registran quién hizo cada cambio.</p>
        <div className="mt-5 max-w-sm">
          <label htmlFor="p-actor" className="etiqueta">Perfil de prueba</label>
          <select id="p-actor" className="campo" value={actor} onChange={(e) => setActor(e.target.value)}>
            {equipo.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </div>
      </div>
      <div aria-live="polite">{mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}</div>
      <Listas estado={estado} filtro={filtro} setFiltro={setFiltro} ejecutarCmd={ejecutarCmd} avisar={setMensaje} />
      <Propuestas estado={estado} actor={actor} ejecutarCmd={ejecutarCmd} />
      <Indicadores estado={estado} />
      <Conciliacion estado={estado} filtro={filtro} />
      <Historial estado={estado} />
      <Respaldo spa={spa} />
    </main>
  )
}

function Listas({ estado, filtro, setFiltro, ejecutarCmd, avisar }) {
  const [abierta, setAbierta] = useState(null) // { id, modo: 'archivar' | 'proponer', revision }
  const filas = filasExportacion(estado, filtro)
  return (
    <Bloque id="t-listas" titulo="Inscripciones" bajada="Ordenadas por ritual, franja y llegada.">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="fl-r" className="etiqueta">Ritual</label>
          <select id="fl-r" className="campo" value={filtro.ritualId} onChange={(e) => setFiltro({ ...filtro, ritualId: e.target.value })}>
            <option value="">Todos</option>
            {estado.entidades.rituales.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="fl-f" className="etiqueta">Franja</label>
          <select id="fl-f" className="campo" value={filtro.franjaId} onChange={(e) => setFiltro({ ...filtro, franjaId: e.target.value })}>
            <option value="">Todas</option>
            {estado.entidades.franjas.map((f) => <option key={f.id} value={f.id}>{f.etiqueta}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end py-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-cobre-500" checked={filtro.incluirArchivadas} onChange={(e) => setFiltro({ ...filtro, incluirArchivadas: e.target.checked })} />
          Incluir archivadas
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-madera-500">{filas.length} inscripción(es) con estos filtros.</p>
        <div className="flex gap-2">
          <button className="btn-chico" onClick={() => descargar('gafarov-inscripciones.csv', aCSV(filas), 'text/csv;charset=utf-8')}>Descargar CSV</button>
          <button className="btn-chico" onClick={() => copiar(aCSV(filas), avisar)}>Copiar CSV</button>
        </div>
      </div>
      <ul className="mt-4 divide-y divide-madera-200">
        {!filas.length && <li className="py-4 text-sm text-madera-500">No hay inscripciones con estos filtros.</li>}
        {filas.map((f) => (
          <li key={f.id} className="py-4">
            <div className="flex flex-wrap items-start gap-4">
              <span className={`font-titulo text-4xl leading-none ${f.archivada ? 'text-madera-500' : 'text-cobre-500'}`} aria-label={f.archivada ? 'Archivada' : `Puesto ${f.posicion}`}>{f.archivada ? '—' : f.posicion}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{f.nombre} <span className="text-sm font-normal text-madera-500">· {f.id}</span></p>
                <p className="break-all text-sm text-madera-700">{f.email}</p>
                <p className="text-sm text-madera-500">{f.ritual} · {f.franja}{f.sector ? ` · ${f.sector}` : ''} · {f.estado} · {usd(f.importeReferenciaUSD)}</p>
              </div>
              {!f.archivada && (
                <div className="flex gap-2">
                  <button className="btn-chico" onClick={() => setAbierta({ id: f.id, modo: 'proponer', revision: estado.revision })}>Proponer cambio</button>
                  <button className="btn-chico" onClick={() => setAbierta({ id: f.id, modo: 'archivar', revision: estado.revision })}>Archivar</button>
                </div>
              )}
            </div>
            {abierta?.id === f.id && abierta.modo === 'archivar' && (
              <Archivar onCancelar={() => setAbierta(null)} onConfirmar={(motivo) => ejecutarCmd('archivar', { inscripcionId: f.id, motivo }, abierta.revision, () => setAbierta(null))} />
            )}
            {abierta?.id === f.id && abierta.modo === 'proponer' && (
              <Proponer estado={estado} ins={buscarInscripcion(estado, f.id)} onCancelar={() => setAbierta(null)}
                onEnviar={(datos) => ejecutarCmd('proponerCambio', datos, abierta.revision, () => setAbierta(null))} />
            )}
          </li>
        ))}
      </ul>
    </Bloque>
  )
}

function Archivar({ onCancelar, onConfirmar }) {
  const [motivo, setMotivo] = useState('')
  return (
    <div className="mt-4 rounded-xl bg-vapor-100 p-4">
      <p className="text-sm">Archivar saca a esta persona de la lista activa. El registro y su historial se conservan.</p>
      <label htmlFor="a-motivo" className="etiqueta mt-3">Motivo (opcional)</label>
      <input id="a-motivo" className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <div className="mt-3 flex gap-2">
        <button className="btn-chico" onClick={onCancelar}>Cancelar</button>
        <button className="btn-chico !border-cobre-600 !text-cobre-700" onClick={() => onConfirmar(motivo)}>Confirmar archivo</button>
      </div>
    </div>
  )
}

function Proponer({ estado, ins, onCancelar, onEnviar }) {
  const ritual = buscarRitual(estado, ins.ritualId)
  const [cambios, setCambios] = useState({ franjaId: ins.franjaId, sector: ins.sector, nombre: ins.nombre })
  const [motivo, setMotivo] = useState('')
  const enviar = () => {
    const c = Object.fromEntries(Object.entries(cambios).filter(([k, v]) => v !== ins[k]))
    onEnviar({ inscripcionId: ins.id, versionPartida: ins.version, cambios: c, motivo })
  }
  return (
    <div className="mt-4 space-y-3 rounded-xl bg-vapor-100 p-4">
      <p className="text-sm">La propuesta no cambia la lista. Otra persona del equipo la aprueba o la rechaza. Parte de la versión {ins.version}.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="pr-f" className="etiqueta">Franja</label>
          <select id="pr-f" className="campo" value={cambios.franjaId} onChange={(e) => setCambios({ ...cambios, franjaId: e.target.value })}>
            {estado.entidades.franjas.map((f) => <option key={f.id} value={f.id}>{f.etiqueta} · {largoCola(estado, ins.ritualId, f.id)}/{estado.config.topeLista}</option>)}
          </select>
        </div>
        {pideSector(ritual) && (
          <div>
            <label htmlFor="pr-s" className="etiqueta">Sector</label>
            <select id="pr-s" className="campo" value={cambios.sector ?? ''} onChange={(e) => setCambios({ ...cambios, sector: e.target.value })}>
              <option value="femenino">Femenino</option>
              <option value="masculino">Masculino</option>
            </select>
          </div>
        )}
        <div>
          <label htmlFor="pr-n" className="etiqueta">Nombre</label>
          <input id="pr-n" className="campo" value={cambios.nombre} onChange={(e) => setCambios({ ...cambios, nombre: e.target.value })} />
        </div>
      </div>
      <div>
        <label htmlFor="pr-m" className="etiqueta">Motivo</label>
        <input id="pr-m" className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <button className="btn-chico" onClick={onCancelar}>Cancelar</button>
        <button className="btn-chico !border-cobre-600 !text-cobre-700" onClick={enviar}>Crear propuesta</button>
      </div>
    </div>
  )
}

function Propuestas({ estado, actor, ejecutarCmd }) {
  const [motivos, setMotivos] = useState({})
  const describir = (c) => Object.entries(c).map(([k, v]) => (k === 'franjaId' ? `franja → ${nombreFranja(estado, v)}` : k === 'sector' ? `sector → ${v}` : `nombre → ${v}`)).join(', ')
  const lista = [...estado.entidades.propuestas].reverse()
  return (
    <Bloque id="t-prop" titulo="Propuestas de cambio" bajada="Una corrección aprobada crea un ajuste vinculado. No se reescribe el historial.">
      <ul className="space-y-4">
        {!lista.length && <li className="text-sm text-madera-500">No hay propuestas.</li>}
        {lista.map((p) => {
          const ins = buscarInscripcion(estado, p.inscripcionId)
          return (
            <li key={p.id} className="rounded-xl border border-madera-200 p-4">
              <p className="font-medium">{p.id} · <span className={p.estado === 'pendiente' ? 'text-cobre-700' : 'text-madera-500'}>{p.estado}</span></p>
              <p className="mt-1 text-sm">Sobre {p.inscripcionId} ({ins?.nombre}), desde la versión {p.versionPartida}: {describir(p.cambios)}.</p>
              <p className="text-sm text-madera-500">Motivo: {p.motivo} · Creó: {nombreActor(estado, p.creador)}</p>
              {p.decisor && <p className="text-sm text-madera-500">Decidió: {nombreActor(estado, p.decisor)}{p.motivoDecision ? ` · ${p.motivoDecision}` : ''}</p>}
              {p.estado === 'pendiente' && (
                <div className="mt-3 space-y-2">
                  {p.creador === actor && <p className="text-sm text-madera-500">Para decidirla, cambiá a otro perfil de prueba.</p>}
                  <label htmlFor={`m-${p.id}`} className="etiqueta">Motivo de la decisión (opcional)</label>
                  <input id={`m-${p.id}`} className="campo" value={motivos[p.id] ?? ''} onChange={(e) => setMotivos({ ...motivos, [p.id]: e.target.value })} />
                  <div className="flex gap-2">
                    <button className="btn-chico" onClick={() => ejecutarCmd('decidirPropuesta', { propuestaId: p.id, decision: 'rechazada', motivo: motivos[p.id] }, estado.revision)}>Rechazar</button>
                    <button className="btn-chico !border-cobre-600 !text-cobre-700" onClick={() => ejecutarCmd('decidirPropuesta', { propuestaId: p.id, decision: 'aprobada', motivo: motivos[p.id] }, estado.revision)}>Aprobar</button>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Bloque>
  )
}

function Indicadores({ estado }) {
  const tope = estado.config.topeLista
  const largos = []
  for (const r of estado.entidades.rituales) for (const f of estado.entidades.franjas) { const n = largoCola(estado, r.id, f.id); if (n) largos.push(n) }
  const decididas = estado.entidades.propuestas.filter((p) => p.estado !== 'pendiente')
  const items = [
    ['Listas con gente en espera', String(largos.length)],
    ['Promedio de personas por lista con gente', promedio(largos).texto],
    ['Ocupación de esas listas', porcentaje(largos.reduce((a, b) => a + b, 0), largos.length * tope).texto],
    ['Propuestas aprobadas sobre decididas', porcentaje(decididas.filter((p) => p.estado === 'aprobada').length, decididas.length).texto],
  ]
  return (
    <Bloque id="t-ind" titulo="Indicadores" bajada="Calculados desde los registros. Sin denominador se muestra «Sin datos».">
      <dl className="grid gap-4 sm:grid-cols-2">
        {items.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-vapor-100 p-4">
            <dt className="text-sm text-madera-500">{k}</dt>
            <dd className="mt-1 font-titulo text-3xl">{v}</dd>
          </div>
        ))}
      </dl>
    </Bloque>
  )
}

function Conciliacion({ estado, filtro }) {
  const c = useMemo(() => conciliar(estado, filasExportacion(estado)), [estado])
  const filtradas = filasExportacion(estado, { ...filtro, incluirArchivadas: false })
  const fichaFiltrada = estado.entidades.inscripciones.filter((i) => !i.archivada && (!filtro.ritualId || i.ritualId === filtro.ritualId) && (!filtro.franjaId || i.franjaId === filtro.franjaId)).length
  return (
    <Bloque id="t-conc" titulo="Conciliación" bajada="Cada lista reconstruida desde sus eventos, comparada con la ficha y con la exportación.">
      <Aviso tipo={c.coincide ? 'ok' : 'error'} titulo={c.coincide ? 'Todo coincide' : 'Hay diferencias'}>
        Ficha: {c.totalFicha} en espera, {usd(c.importeFicha)} de referencia congelado. Eventos: {c.totalEventos} en espera, {usd(c.importeEventos)}.
        <span className="mt-1 block">Comandos: {c.comandos.aplicados} aplicados y {c.comandos.rechazados} rechazado(s), con {c.comandos.eventos} eventos. {c.comandos.coincide ? 'Cada aplicado tiene su evento y ningún rechazado tiene eventos; revisiones consecutivas.' : `Diferencias: ${[...c.comandos.aplicadosSinEvento.map((x) => `${x} sin evento`), ...c.comandos.rechazadosConEvento.map((x) => `${x} rechazado con evento`), ...c.comandos.eventosHuerfanos.map((x) => `${x} sin comando aplicado`), ...(c.comandos.revisionesConsecutivas ? [] : ['revisiones no consecutivas'])].join(', ')}.`}</span>
        <span className="mt-1 block text-xs">El importe es solo de referencia: la demo no factura ni hace cierres.</span>
        {c.notas.map((n) => <span key={n} className="mt-1 block">{n}</span>)}
      </Aviso>
      <p className="mt-3 text-sm text-madera-700">Con los filtros actuales: exportación {filtradas.length} fila(s) activas, ficha {fichaFiltrada}. {filtradas.length === fichaFiltrada ? 'Coinciden.' : 'No coinciden.'}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <caption className="sr-only">Conciliación por lista</caption>
          <thead className="text-madera-500"><tr><th className="py-2 font-medium">Lista</th><th className="font-medium">Ficha</th><th className="font-medium">Eventos</th><th className="font-medium">Exportación</th><th className="font-medium">Estado</th></tr></thead>
          <tbody className="divide-y divide-madera-200">
            {c.filas.map((f) => (
              <tr key={f.ritualId + f.franjaId}>
                <td className="py-2 pr-2">{nombreRitual(estado, f.ritualId)} · {nombreFranja(estado, f.franjaId)}</td>
                <td>{f.ficha}</td><td>{f.eventos}</td><td>{f.exportadas}</td>
                <td>{f.coincide ? 'Coincide' : `Diferencia ${f.diferencia > 0 ? '+' : ''}${f.diferencia}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Bloque>
  )
}

const resumen = (o) => Object.entries(o || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ')

function Historial({ estado }) {
  return (
    <Bloque id="t-hist" titulo="Historial" bajada={`Revisión vigente: ${estado.revision}. Los registros no se reescriben.`}>
      <details className="rounded-xl bg-vapor-100 p-4">
        <summary className="cursor-pointer font-medium">Comandos ({estado.comandos.length})</summary>
        <ul className="mt-3 space-y-3 text-sm">
          {[...estado.comandos].reverse().map((c) => (
            <li key={c.id} className="break-words">
              <p className="font-medium">{c.id} · {c.tipo} · {c.estado === 'aplicado' ? `aplicado (rev. ${c.revisionResultante})` : 'rechazado'}</p>
              <p className="text-madera-500">{formatoInstante(c.instante)} · {nombreActor(estado, c.actor)} · entidad {c.entidad} · esperaba rev. {c.revisionEsperada}</p>
              <p className="text-madera-500">Datos: {resumen(c.datos)}</p>
              {c.motivoRechazo && <p className="text-alerta-700">{c.motivoRechazo}</p>}
            </li>
          ))}
        </ul>
      </details>
      <details className="mt-3 rounded-xl bg-vapor-100 p-4">
        <summary className="cursor-pointer font-medium">Eventos ({estado.eventos.length})</summary>
        <ul className="mt-3 space-y-3 text-sm">
          {[...estado.eventos].reverse().map((e) => (
            <li key={e.id} className="break-words">
              <p className="font-medium">{e.id} · {e.tipo} · {e.entidadId}</p>
              <p className="text-madera-700">{e.efecto}{e.motivo ? ` · Motivo: ${e.motivo}` : ''}</p>
              <p className="text-madera-500">Antes: {e.estadoAnterior ? resumen(e.estadoAnterior) : '—'} · Después: {resumen(e.estadoNuevo)}</p>
              <p className="text-madera-500">{formatoInstante(e.instante)} · comando {e.comandoId} · rev. {e.revision}{e.propuestaId ? ` · ajuste de ${e.propuestaId}` : ''}</p>
            </li>
          ))}
        </ul>
      </details>
    </Bloque>
  )
}

export function Respaldo({ spa }) {
  const { estado, restaurar, reiniciarDemo, simulandoFallo, alternarFallo } = spa
  const [candidata, setCandidata] = useState(null)
  const [pidiendoReinicio, setPidiendoReinicio] = useState(false)
  const [aviso, setAviso] = useState(null)
  const leerArchivo = async (e) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const r = interpretarCopia(await archivo.text())
    if (r.ok) { setCandidata(r); setAviso(null) } else { setCandidata(null); setAviso({ tipo: 'error', titulo: 'Copia rechazada. No se cambió nada.', texto: r.errores.join(' ') }) }
  }
  const confirmar = () => {
    try {
      restaurar(candidata.estado)
      setAviso({ tipo: 'ok', texto: `Copia restaurada${candidata.migrada ? ' (migrada de v1 a v2)' : ''}.` })
    } catch (err) {
      setAviso({ tipo: 'error', titulo: 'No se pudo guardar la copia.', texto: `El estado anterior sigue intacto. ${err.message}` })
    }
    setCandidata(null)
  }
  const n = (e) => e.entidades.inscripciones.length
  return (
    <Bloque id="t-resp" titulo="Copia de seguridad" bajada="Solo usa la clave de esta app en este navegador.">
      <div className="flex flex-wrap gap-3">
        {estado && <button className="btn-chico" onClick={() => descargar(`gafarov-copia-rev${estado.revision}.json`, JSON.stringify(estado, null, 2), 'application/json')}>Descargar copia</button>}
        {estado && <button className="btn-chico" onClick={() => copiar(JSON.stringify(estado, null, 2), setAviso)}>Copiar copia</button>}
        <button className="btn-chico" onClick={() => setPidiendoReinicio(true)}>Reiniciar demo</button>
        <label className="btn-chico cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-cobre-500">
          Elegir copia para restaurar
          <input type="file" accept="application/json,.json" className="sr-only" onChange={leerArchivo} />
        </label>
      </div>
      <div className="mt-4 space-y-3" aria-live="polite">
        {aviso && <Aviso tipo={aviso.tipo} titulo={aviso.titulo}>{aviso.texto}</Aviso>}
        {pidiendoReinicio && (
          <Aviso titulo="¿Reiniciar la demo?" accion={<div className="flex gap-2"><button className="btn-chico" onClick={() => setPidiendoReinicio(false)}>Cancelar</button><button className="btn-chico !border-cobre-600 !text-cobre-700" onClick={reiniciarDemo}>Sí, reiniciar</button></div>}>
            Se borra solo la clave «gafarov_spa» de este navegador, con todas las inscripciones, el historial y el borrador, y se vuelve a cargar la semilla. Si querés conservar algo, descargá o copiá una copia antes.
          </Aviso>
        )}
        {candidata && (
          <Aviso titulo="¿Restaurar esta copia?" accion={<div className="flex gap-2"><button className="btn-chico" onClick={() => setCandidata(null)}>Cancelar</button><button className="btn-chico !border-cobre-600 !text-cobre-700" onClick={confirmar}>Sí, restaurar</button></div>}>
            Revisión {candidata.estado.revision}, {n(candidata.estado)} inscripciones{candidata.migrada ? ', migrada de v1' : ''}. Reemplaza el estado actual{estado ? ` (revisión ${estado.revision}, ${n(estado)} inscripciones)` : ''}.
          </Aviso>
        )}
      </div>
      {estado && (
        <label className="mt-6 flex items-start gap-3 rounded-xl border border-dashed border-madera-300 p-4 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-cobre-500" checked={simulandoFallo} onChange={(e) => alternarFallo(e.target.checked)} />
          <span><strong>Prueba de fallo de guardado.</strong> Mientras esté activa, cada guardado falla. Sirve para comprobar que no se pierde nada y que el reintento guarda una sola vez.</span>
        </label>
      )}
    </Bloque>
  )
}
