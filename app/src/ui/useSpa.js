import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ejecutar } from '../domain/motor.js'
import { crearSemilla } from '../domain/semilla.js'
import { CLAVE_ESTADO, cargarInicial, crearAdaptador, interpretarCopia, persistir, reemplazar, reiniciar } from '../domain/persistencia.js'
import { relojSistema } from '../domain/reloj.js'

export const nuevoId = (prefijo) => `${prefijo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase()

// Puente entre la interfaz y el dominio. Sin reglas de negocio acá.
// Si el navegador no deja usar localStorage, la demo sigue en memoria y lo avisa.
function almacenamiento() {
  try {
    const s = window.localStorage
    s.getItem(CLAVE_ESTADO)
    return { s, aviso: null }
  } catch {
    const m = new Map()
    return { s: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) },
      aviso: 'Este navegador no permite guardar datos. Lo que hagas se pierde al recargar.' }
  }
}
const ALMACEN = almacenamiento()
const BASE = crearAdaptador(ALMACEN.s)

export function useSpa() {
  const fallarGuardado = useRef(false)
  const adaptador = useMemo(() => {
    return {
      leer: BASE.leer,
      guardar: (e) => {
        if (fallarGuardado.current) throw new Error('Fallo simulado del adaptador de guardado (prueba de fallo).')
        BASE.guardar(e)
      },
    }
  }, [])
  const [carga] = useState(() => cargarInicial(BASE, crearSemilla))
  const [estado, setEstado] = useState(carga.ok ? carga.estado : null)
  const [simulandoFallo, setSimulandoFallo] = useState(false)
  const estadoRef = useRef(estado)
  useLayoutEffect(() => { estadoRef.current = estado }, [estado])

  // Otra pestaña guardó: tomamos su copia si es válida.
  useEffect(() => {
    const alCambiar = (ev) => {
      if (ev.key !== CLAVE_ESTADO || ev.newValue === null) return
      const r = interpretarCopia(ev.newValue)
      if (r.ok) setEstado(r.estado)
    }
    window.addEventListener('storage', alCambiar)
    return () => window.removeEventListener('storage', alCambiar)
  }, [])

  const leerVigente = useCallback(() => {
    const texto = adaptador.leer()
    if (texto) {
      const r = interpretarCopia(texto)
      if (r.ok && r.estado.revision > (estadoRef.current?.revision ?? -1)) return r.estado
    }
    return estadoRef.current
  }, [adaptador])

  // Ejecuta un comando: lee la copia vigente, aplica reglas, guarda una vez y recién ahí actualiza la pantalla.
  const despachar = useCallback((comando) => {
    const vigente = leerVigente()
    const r = persistir(adaptador, vigente, ejecutar(vigente, comando, relojSistema))
    setEstado(r.estado)
    return r
  }, [adaptador, leerVigente])

  const refrescar = useCallback(() => {
    const v = leerVigente()
    setEstado(v)
    return v
  }, [leerVigente])

  // Restaurar (ya confirmado por la persona): solo reemplaza la clave propia.
  const restaurar = useCallback((nuevo) => {
    if (fallarGuardado.current) throw new Error('Fallo simulado del adaptador de guardado (prueba de fallo).')
    reemplazar(ALMACEN.s, nuevo)
    setEstado(nuevo)
  }, [])

  const alternarFallo = (v) => {
    fallarGuardado.current = v
    setSimulandoFallo(v)
  }

  // Reinicio confirmado por la persona: borra solo la clave propia y recarga (vuelve la semilla).
  const reiniciarDemo = useCallback(() => {
    reiniciar(ALMACEN.s)
    window.location.hash = ''
    window.location.reload()
  }, [])

  return { almacenamientoAviso: ALMACEN.aviso, estado, carga, despachar, refrescar, restaurar, reiniciarDemo, simulandoFallo, alternarFallo }
}

// Borrador: vive dentro de la misma clave, fuera del dominio. No ocupa lugar ni consume numeración.
export const leerBorrador = () => BASE.leerBorrador()
export const guardarBorrador = (b) => BASE.guardarBorrador(b)
export const borrarBorrador = () => BASE.borrarBorrador()
