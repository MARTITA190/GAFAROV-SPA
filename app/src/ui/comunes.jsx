import { buscarFranja, buscarRitual } from '../domain/reglas.js'

export const usd = (n) => `USD ${Number(n).toLocaleString('es-AR')}`
export const nombreRitual = (e, id) => buscarRitual(e, id)?.nombre ?? id
export const nombreFranja = (e, id) => buscarFranja(e, id)?.etiqueta ?? id
export const nombreActor = (e, id) => e.entidades.actores.find((a) => a.id === id)?.nombre ?? id
export const sectorTexto = (s) => (s ? `Sector ${s}` : 'Sin sector')

export function Aviso({ tipo = 'info', titulo, children, accion }) {
  const estilos = {
    info: 'border-madera-200 bg-white text-madera-800',
    error: 'border-madera-700 border-l-4 bg-white text-madera-700',
    ok: 'border-salvia bg-white text-madera-900',
  }
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${estilos[tipo]}`}>
      {titulo && <p className="font-semibold">{titulo}</p>}
      {children && <div className={titulo ? 'mt-1' : ''}>{children}</div>}
      {accion && <div className="mt-3">{accion}</div>}
    </div>
  )
}

export function Vapor({ className = '' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M20 54c0-8 8-8 8-16s-6-8-6-16" />
      <path d="M32 54c0-8 8-8 8-16s-6-8-6-16" />
      <path d="M44 54c0-8 8-8 8-16s-6-8-6-16" />
    </svg>
  )
}

export function Barra({ largo, tope }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-vapor-200" aria-hidden="true">
      <div className={`h-full rounded-full ${largo >= tope ? 'bg-madera-700' : 'bg-cobre-500'}`} style={{ width: `${(largo / tope) * 100}%` }} />
    </div>
  )
}
