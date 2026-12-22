import { useEffect, useState } from 'react'
import { Anotarme, Grilla, Horarios, Portada, Rituales } from './ui/Publico.jsx'
import Panel, { Respaldo } from './ui/Panel.jsx'
import { Aviso } from './ui/comunes.jsx'
import { useSpa } from './ui/useSpa.js'

const enPanel = () => window.location.hash === '#panel'

export default function App() {
  const spa = useSpa()
  const [panel, setPanel] = useState(enPanel)
  const [preseleccion, setPreseleccion] = useState(null)
  useEffect(() => {
    const f = () => { setPanel(enPanel()); if (enPanel()) window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const { estado, carga } = spa

  return (
    <>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Ir al contenido</a>
      <header className="sticky top-0 z-40 border-b border-madera-200 bg-vapor-50/95 backdrop-blur">
        <nav className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-3" aria-label="Principal">
          <a href="#" className="font-titulo text-2xl font-semibold text-madera-800">Gafarov <span className="text-cobre-500">SPA</span></a>
          <div className="flex items-center gap-1 text-sm">
            {!panel && <a href="#listas" className="hidden rounded-full px-3 py-2 hover:bg-vapor-100 sm:inline">Listas</a>}
            {!panel && <a href="#anotarme" className="rounded-full bg-madera-700 px-4 py-2 text-white hover:bg-madera-900">Anotarme</a>}
            <a href={panel ? '#' : '#panel'} className="rounded-full px-3 py-2 hover:bg-vapor-100">{panel ? 'Volver al sitio' : 'Panel'}</a>
          </div>
        </nav>
      </header>
      {spa.almacenamientoAviso && (
        <div className="mx-auto max-w-5xl px-5 pt-4"><Aviso tipo="error">{spa.almacenamientoAviso}</Aviso></div>
      )}
      {!estado ? (
        <main id="contenido" className="mx-auto max-w-2xl space-y-6 px-5 py-16">
          <h1 className="text-4xl">No pudimos leer los datos guardados</h1>
          <Aviso tipo="error" titulo="La copia guardada en este navegador está dañada o es de otra versión. No la tocamos.">{carga.errores.join(' ')}</Aviso>
          <p className="text-sm text-madera-700">Podés restaurar una copia válida. Hasta entonces no se muestra nada ni se cargan datos de ejemplo.</p>
          <Respaldo spa={spa} />
        </main>
      ) : panel ? (
        <Panel spa={spa} />
      ) : (
        <main id="contenido">
          <Portada />
          <Rituales estado={estado} />
          <Horarios estado={estado} />
          <Grilla estado={estado} onAnotarse={(ritualId, franjaId) => setPreseleccion({ ritualId, franjaId, n: Date.now() })} />
          <Anotarme estado={estado} despachar={spa.despachar} refrescar={spa.refrescar} preseleccion={preseleccion} onPreseleccionUsada={() => setPreseleccion(null)} />
        </main>
      )}
      <footer className="border-t border-madera-200 bg-madera-900 px-5 py-10 text-sm text-vapor-50">
        <div className="mx-auto max-w-5xl space-y-2">
          <p className="font-titulo text-xl text-white">Gafarov SPA</p>
          <p>Abierto de 12 a 22.</p>
          <p>Demo de una sola sesión de edición, con datos de prueba guardados solo en este navegador. No se sincroniza con otras computadoras ni garantiza lugares entre ellas.</p>
        </div>
      </footer>
    </>
  )
}
