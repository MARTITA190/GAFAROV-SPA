import { useEffect, useRef, useState } from 'react'
import { HORARIO } from '../domain/catalogo.js'
import { huella, largoCola, listaCompleta, normalizarEmail, pideSector, posicionPrevista, validarInscripcion, buscarRitual, buscarFranja } from '../domain/reglas.js'
import { fechaCorta, proximaFecha, relojSistema } from '../domain/reloj.js'
import { Aviso, Barra, Vapor, nombreFranja, nombreRitual, sectorTexto, usd } from './comunes.jsx'
import { borrarBorrador, guardarBorrador, leerBorrador, nuevoId } from './useSpa.js'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

export function Portada() {
  return (
    <section className="relative overflow-hidden bg-madera-700 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0,transparent_46px,rgba(0,0,0,0.12)_46px,rgba(0,0,0,0.12)_48px)]" />
      <div className="relative mx-auto max-w-5xl px-5 py-20 sm:py-32">
        <Vapor className="h-14 w-14 text-salvia" />
        <p className="mt-6 rotulo !text-vapor-50">Baño ruso urbano</p>
        <h1 className="mt-3 max-w-2xl font-titulo text-5xl leading-[1.05] !text-white sm:text-6xl">Calor de madera. Vapor blanco. Tiempo para vos.</h1>
        <p className="mt-6 max-w-xl text-lg text-vapor-50">Nuestros rituales más pedidos se llenan rápido. Si no hay lugar, anotate en la lista de espera. Te mostramos tu puesto en la fila.</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <a href="#anotarme" className="btn bg-white text-madera-700 hover:bg-vapor-50">Anotarme en la lista</a>
          <a href="#listas" className="btn border border-white/50 text-white hover:bg-white/10">Ver las listas</a>
        </div>
      </div>
    </section>
  )
}

export function Rituales({ estado }) {
  return (
    <section id="rituales" className="seccion" aria-labelledby="t-rituales">
      <p className="rotulo">Rituales</p>
      <h2 id="t-rituales" className="mt-2 text-4xl">Cinco maneras de entrar en calor</h2>
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {estado.entidades.rituales.map((r) => (
          <li key={r.id} className="tarjeta">
            <h3 className="text-2xl">{r.nombre}</h3>
            <p className="mt-2 text-sm text-madera-500">{r.duracion} · {r.conSector ? 'Por sector' : 'Para dos, sin sector'}</p>
            <p className="mt-6 font-titulo text-2xl text-madera-700">{usd(r.precioUSD)}</p>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-madera-500">Precios en dólares de referencia. Esta página no cobra nada.</p>
    </section>
  )
}

export function Horarios({ estado }) {
  return (
    <section id="horarios" className="bg-vapor-100" aria-labelledby="t-horarios">
      <div className="seccion">
        <p className="rotulo">Horarios</p>
        <h2 id="t-horarios" className="mt-2 text-4xl">Abrimos de {HORARIO.apertura} a {HORARIO.cierre}</h2>
        <p className="mt-4 max-w-xl text-madera-700">Los sectores femenino y masculino usan el baño en días distintos. El masaje para dos no tiene sector.</p>
        <p className="mt-8 text-sm font-medium text-madera-800">Franjas con lista de espera</p>
        <ul className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {estado.entidades.franjas.map((f) => (
            <li key={f.id} className="tarjeta">
              <p className="font-titulo text-2xl">{f.etiqueta}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Grilla({ estado, onAnotarse }) {
  const tope = estado.config.topeLista
  return (
    <section id="listas" className="seccion" aria-labelledby="t-listas">
      <p className="rotulo">Listas de espera</p>
      <h2 id="t-listas" className="mt-2 text-4xl">Cuánta gente espera hoy</h2>
      <p className="mt-4 max-w-xl text-madera-700">Cada ritual tiene una lista por franja, de hasta {tope} personas. Se ordena por llegada.</p>
      <div className="mt-10 space-y-5">
        {estado.entidades.rituales.map((r) => (
          <div key={r.id} className="tarjeta">
            <h3 className="text-2xl">{r.nombre}</h3>
            <ul className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {estado.entidades.franjas.map((f) => {
                const largo = largoCola(estado, r.id, f.id)
                const llena = largo >= tope
                return (
                  <li key={f.id} className="rounded-xl bg-vapor-50 p-3 sm:p-4" data-testid={`celda-${r.id}-${f.id}`}>
                    <p className="text-sm font-medium">{f.etiqueta}</p>
                    <p className="mt-1 text-sm text-madera-500">{llena ? <strong className="text-madera-800">Lista completa</strong> : <><span className="font-semibold text-madera-800">{largo}</span> de {tope} en espera</>}</p>
                    <div className="mt-3"><Barra largo={largo} tope={tope} /></div>
                    <button type="button" className="btn-chico mt-3 w-full justify-center" disabled={llena}
                      aria-label={llena ? `${r.nombre}, ${f.etiqueta}: lista completa` : `Anotarme en ${r.nombre}, ${f.etiqueta}`}
                      onClick={() => onAnotarse(r.id, f.id)}>{llena ? 'Sin lugar' : 'Anotarme'}</button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

const CAMPOS_VACIOS = { ritualId: '', franjaId: '', sector: '', nombre: '', email: '' }
const nuevoBorrador = (estado) => ({
  id: nuevoId('BOR'), catalogoVersion: estado.config.catalogoVersion, actualizadoEn: new Date().toISOString(),
  campos: { ...CAMPOS_VACIOS }, comandoId: null, huellaComando: null,
})

export function Anotarme({ estado, despachar, refrescar, preseleccion, onPreseleccionUsada }) {
  const [borrador, setBorrador] = useState(() => leerBorrador() ?? nuevoBorrador(estado))
  const [paso, setPaso] = useState('formulario')
  const [errores, setErrores] = useState({ campos: {}, general: [] })
  const [aviso, setAviso] = useState(null)
  const [revisionEsperada, setRevisionEsperada] = useState(null)
  const [puestoRevisado, setPuestoRevisado] = useState(null) // puesto previsto al revisar; no cambia solo
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState(null)
  const tituloRef = useRef(null)
  const c = borrador.campos
  const ritual = buscarRitual(estado, c.ritualId)
  const conSector = pideSector(ritual)

  const montado = useRef(false)
  // Al cambiar de paso (no al cargar la página) el foco va al título, para teclado y lectores de pantalla.
  useEffect(() => {
    if (montado.current) tituloRef.current?.focus()
    montado.current = true
  }, [paso])

  const actualizar = (cambios) => {
    const b = { ...borrador, campos: { ...borrador.campos, ...cambios }, actualizadoEn: new Date().toISOString() }
    setBorrador(b)
    if (!guardarBorrador(b)) setAviso({ tipo: 'info', texto: 'No pudimos guardar el borrador en este navegador. Lo que escribiste sigue en pantalla.' })
    const quitar = Object.keys(cambios)
    setErrores((e) => ({ campos: Object.fromEntries(Object.entries(e.campos).filter(([k]) => !quitar.includes(k))), general: [] }))
  }

  const [focoPendiente, setFocoPendiente] = useState(null)
  // Botón «Anotarme» de la grilla: completa ritual y franja y lleva al formulario.
  useEffect(() => {
    if (!preseleccion) return
    onPreseleccionUsada?.() // se usa una sola vez: al volver del panel no pisa el borrador
    const r = buscarRitual(estado, preseleccion.ritualId)
    setPaso('formulario')
    setAviso(null)
    actualizar({ ritualId: preseleccion.ritualId, franjaId: preseleccion.franjaId, sector: pideSector(r) ? c.sector : '' })
    setFocoPendiente(pideSector(r) ? 'f-sector' : 'f-nombre')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preseleccion])

  // El foco se mueve después de que React dibuja el campo (el sector puede no existir todavía).
  useEffect(() => {
    if (!focoPendiente) return
    const el = document.getElementById(focoPendiente)
    if (!el) return
    document.getElementById('anotarme')?.scrollIntoView()
    el.focus({ preventScroll: true })
    setFocoPendiente(null)
  }, [focoPendiente, borrador])

  const cambiarRitual = (id) => {
    const r = buscarRitual(estado, id)
    // El sector desaparece con el ritual para dos y vuelve (vacío) al cambiar.
    actualizar({ ritualId: id, sector: pideSector(r) ? (pideSector(ritual) ? c.sector : '') : '' })
  }

  const datosComando = () => ({ ...c, sector: conSector ? c.sector || null : null, catalogoVersion: borrador.catalogoVersion })

  const irARevision = (e) => {
    e.preventDefault()
    setAviso(null)
    const vigente = refrescar()
    const v = validarInscripcion(vigente, datosComando())
    if (!v.valido) {
      setErrores({ campos: v.campos, general: v.general })
      const primero = ['ritualId', 'franjaId', 'sector', 'nombre', 'email'].find((k) => v.campos[k])
      if (primero) document.getElementById(`f-${primero}`)?.focus()
      return
    }
    // El id de operación se fija al revisar y se conserva para reintentos mientras los datos no cambien.
    const h = huella(v.datos)
    const b = borrador.huellaComando === h && borrador.comandoId ? borrador : { ...borrador, comandoId: nuevoId('CMD'), huellaComando: h }
    setBorrador(b)
    guardarBorrador(b)
    setRevisionEsperada(vigente.revision)
    setPuestoRevisado(posicionPrevista(vigente, v.datos.ritualId, v.datos.franjaId))
    setPaso('revision')
  }

  const confirmar = () => {
    if (enviando) return
    setEnviando(true)
    setAviso(null)
    const r = despachar({ id: borrador.comandoId, tipo: 'inscribir', actor: 'ACT-WEB', revisionEsperada, datos: datosComando() })
    setEnviando(false)
    if (r.ok) {
      borrarBorrador()
      setResultado({ ...r.resultado, ritualId: c.ritualId, franjaId: c.franjaId, sector: conSector ? c.sector : null })
      setPaso('confirmado')
      return
    }
    const err = r.error
    if (err.codigo === 'VALIDACION') {
      setErrores({ campos: err.campos, general: err.general })
      setAviso({ tipo: 'error', texto: err.mensaje })
      setPaso('formulario')
    } else if (err.codigo === 'CONFLICTO_REVISION') {
      setAviso(null) // el aviso de revisión obsoleta lo muestra la propia revisión
    } else if (err.codigo === 'CATALOGO') {
      setAviso({ tipo: 'error', titulo: 'Los datos cambiaron', texto: err.mensaje, revisar: true })
    } else if (err.codigo === 'GUARDADO') {
      setAviso({ tipo: 'error', titulo: 'No se guardó', texto: err.mensaje, reintentar: true })
    } else {
      setAviso({ tipo: 'error', texto: err.mensaje })
    }
  }

  const volverARevisar = () => {
    const vigente = refrescar()
    const v = validarInscripcion(vigente, datosComando())
    setRevisionEsperada(vigente.revision)
    setPuestoRevisado(posicionPrevista(vigente, v.datos.ritualId, v.datos.franjaId))
    if (!v.valido) {
      setErrores({ campos: v.campos, general: v.general })
      setAviso({ tipo: 'error', texto: v.general[0] || 'Revisá los campos marcados.' })
      setPaso('formulario')
    } else setAviso({ tipo: 'info', texto: 'Actualizamos la lista. Revisá de nuevo tu puesto y confirmá.' })
  }

  const otraPersona = () => {
    const b = nuevoBorrador(estado)
    setBorrador(b)
    setResultado(null)
    setErrores({ campos: {}, general: [] })
    setAviso(null)
    setPaso('formulario')
  }

  const err = errores.campos
  const describir = (k) => (err[k] ? `e-${k}` : undefined)

  return (
    <section id="anotarme" className="bg-vapor-100" aria-labelledby="t-anotarme">
      <div className="seccion">
        <p className="rotulo">Lista de espera</p>
        <h2 id="t-anotarme" ref={tituloRef} tabIndex={-1} className="mt-2 text-4xl">
          {paso === 'formulario' && 'Anotate'}{paso === 'revision' && 'Revisá antes de confirmar'}{paso === 'confirmado' && 'Ya estás en la fila'}
        </h2>
        <ol className="mt-4 flex gap-2 text-xs text-madera-500" aria-label="Pasos">
          {['Datos', 'Revisión', 'Confirmación'].map((t, i) => {
            const actual = ['formulario', 'revision', 'confirmado'].indexOf(paso) === i
            return <li key={t} aria-current={actual ? 'step' : undefined} className={`rounded-full px-3 py-1 ${actual ? 'bg-madera-800 text-vapor-50' : 'bg-white'}`}>{i + 1}. {t}</li>
          })}
        </ol>

        <div className="mt-8 max-w-xl space-y-4">
          {aviso && (
            <Aviso tipo={aviso.tipo} titulo={aviso.titulo}
              accion={aviso.revisar ? <button className="btn-secundario" onClick={volverARevisar}>Volver a revisar</button>
                : aviso.reintentar ? <button className="btn-secundario" onClick={confirmar}>Reintentar</button> : null}>
              {aviso.texto}
            </Aviso>
          )}
          {errores.general.map((g) => <Aviso key={g} tipo="error">{g}</Aviso>)}
        </div>

        {paso === 'formulario' && (
          <form onSubmit={irARevision} noValidate className="mt-6 max-w-xl space-y-6">
            <div>
              <label htmlFor="f-ritualId" className="etiqueta">Ritual</label>
              <select id="f-ritualId" className="campo" value={c.ritualId} onChange={(e) => cambiarRitual(e.target.value)} aria-invalid={!!err.ritualId} aria-describedby={describir('ritualId')}>
                <option value="">Elegí un ritual</option>
                {estado.entidades.rituales.map((r) => <option key={r.id} value={r.id}>{r.nombre} · {r.duracion} · {usd(r.precioUSD)}</option>)}
              </select>
              {err.ritualId && <p id="e-ritualId" className="error">{err.ritualId}</p>}
            </div>

            {conSector && (
              <fieldset>
                <legend className="etiqueta">Sector</legend>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {[['femenino', 'Femenino'], ['masculino', 'Masculino']].map(([v, t]) => (
                    <label key={v} className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-4 ${c.sector === v ? 'border-cobre-500 bg-white' : 'border-madera-300 bg-white/60'}`}>
                      <input id={v === 'femenino' ? 'f-sector' : undefined} type="radio" name="sector" value={v} checked={c.sector === v} onChange={() => actualizar({ sector: v })} className="accent-cobre-500" aria-describedby={describir('sector')} />
                      {t}
                    </label>
                  ))}
                </div>
                {err.sector && <p id="e-sector" className="error">{err.sector}</p>}
              </fieldset>
            )}

            <div>
              <label htmlFor="f-franjaId" className="etiqueta">Franja</label>
              <select id="f-franjaId" className="campo" value={c.franjaId} onChange={(e) => actualizar({ franjaId: e.target.value })} aria-invalid={!!err.franjaId} aria-describedby={describir('franjaId')}>
                <option value="">Elegí una franja</option>
                {estado.entidades.franjas.map((f) => {
                  const llena = ritual && listaCompleta(estado, ritual.id, f.id)
                  const detalle = llena ? 'Lista completa' : ritual ? `${largoCola(estado, ritual.id, f.id)} de ${estado.config.topeLista} en espera` : ''
                  return (
                    <option key={f.id} value={f.id} disabled={llena}>
                      {f.etiqueta}{detalle ? ` · ${detalle}` : ''}
                    </option>
                  )
                })}
              </select>
              {err.franjaId && <p id="e-franjaId" className="error">{err.franjaId}</p>}
            </div>

            <div>
              <label htmlFor="f-nombre" className="etiqueta">Nombre</label>
              <input id="f-nombre" className="campo" autoComplete="name" value={c.nombre} onChange={(e) => actualizar({ nombre: e.target.value })} aria-invalid={!!err.nombre} aria-describedby={describir('nombre')} />
              {err.nombre && <p id="e-nombre" className="error">{err.nombre}</p>}
            </div>
            <div>
              <label htmlFor="f-email" className="etiqueta">Email</label>
              <input id="f-email" type="email" inputMode="email" className="campo" autoComplete="email" placeholder="nombre@example.com" value={c.email} onChange={(e) => actualizar({ email: e.target.value })} aria-invalid={!!err.email} aria-describedby={describir('email') ?? 'a-email'} />
              {err.email ? <p id="e-email" className="error">{err.email}</p> : <p id="a-email" className="mt-1 text-xs text-madera-500">Demo con datos de prueba: usá un email @example.com.</p>}
            </div>
            <button type="submit" className="btn-primario w-full sm:w-auto">Revisar</button>
          </form>
        )}

        {paso === 'revision' && <Revision estado={estado} c={c} conSector={conSector} enviando={enviando}
          puesto={puestoRevisado} obsoleta={revisionEsperada !== null && estado.revision !== revisionEsperada}
          onActualizar={volverARevisar}
          onVolver={() => { setAviso(null); setPaso('formulario') }} onConfirmar={confirmar} />}

        {paso === 'confirmado' && resultado && <Confirmacion estado={estado} r={resultado} onOtra={otraPersona} />}
      </div>
    </section>
  )
}

function Revision({ estado, c, conSector, enviando, puesto, obsoleta, onActualizar, onVolver, onConfirmar }) {
  const ritual = buscarRitual(estado, c.ritualId)
  const franja = buscarFranja(estado, c.franjaId)
  const fecha = proximaFecha(franja, relojSistema.ahora(), estado.config.zonaHoraria)
  const filas = [
    ['Ritual', `${ritual.nombre} · ${ritual.duracion}`],
    ...(conSector ? [['Sector', sectorTexto(c.sector)]] : []),
    ['Franja', franja.etiqueta],
    ['Próxima fecha de esa franja', `${DIAS[franja.diaSemana]} ${fechaCorta(fecha)}`],
    ['Nombre', c.nombre.trim()],
    ['Email', normalizarEmail(c.email)],
    ['Importe de referencia', `${usd(ritual.precioUSD)} (no se cobra en esta página)`],
  ]
  return (
    <div className="mt-6 max-w-xl">
      <div className="tarjeta">
        <p className="text-madera-700">Si confirmás ahora, quedás en el puesto <strong className="font-titulo text-3xl text-cobre-500" data-testid="puesto-previsto">{puesto}</strong> de esta lista.</p>
        <dl className="mt-6 divide-y divide-madera-200">
          {filas.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
              <dt className="text-sm text-madera-500">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-madera-500">Hasta que confirmes, esto es un borrador y no ocupa lugar en la lista.</p>
      </div>
      {obsoleta && (
        <div className="mt-6">
          <Aviso tipo="error" titulo="La lista cambió mientras revisabas"
            accion={<button type="button" className="btn-secundario" onClick={onActualizar}>Actualizar y volver a revisar</button>}>
            Otra persona se anotó o se cambió algo. Para no confirmar con datos viejos, actualizá la revisión antes de confirmar. No se guardó nada.
          </Aviso>
        </div>
      )}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
        <button type="button" className="btn-secundario" onClick={onVolver}>Volver y editar</button>
        <button type="button" className="btn-primario" onClick={onConfirmar} disabled={enviando || obsoleta} aria-busy={enviando}>{enviando ? 'Guardando…' : 'Confirmar'}</button>
      </div>
    </div>
  )
}

function Confirmacion({ estado, r, onOtra }) {
  return (
    <div className="mt-6 max-w-xl">
      <div className="tarjeta text-center" data-testid="confirmacion">
        <Vapor className="mx-auto h-10 w-10 text-salvia" />
        <p className="mt-4 text-sm uppercase tracking-[0.18em] text-madera-500" aria-hidden="true">Tu puesto</p>
        <p className="font-titulo text-[7rem] leading-none text-cobre-500" aria-hidden="true">{r.posicion}</p>
        <p className="mt-4 font-titulo text-3xl">Estás en el puesto {r.posicion} de la lista</p>
        <p className="mt-2 text-madera-700">{nombreRitual(estado, r.ritualId)} · {nombreFranja(estado, r.franjaId)}{r.sector ? ` · ${sectorTexto(r.sector).toLowerCase()}` : ''}</p>
        <p className="mt-2 text-sm text-madera-500">Estado: En espera · Inscripción {r.inscripcionId}</p>
        <p className="mt-6 text-sm text-madera-700">Si alguien cancela, el spa avisa primero a quien está más adelante en la fila.</p>
      </div>
      <button className="btn-secundario mt-6" onClick={onOtra}>Anotar a otra persona</button>
    </div>
  )
}
