// Genera las copias de prueba (v1 válida y vacía, e inválidas) que usa e2e/auditoria.mjs.
import { crearSemilla } from '../src/domain/semilla.js'
import fs from 'node:fs'
const s = crearSemilla()
const v1 = { schemaVersion: 1, config: s.config, entidades: s.entidades }
fs.writeFileSync(new URL('./fixtures/', import.meta.url).pathname + 'v1-valida.json', JSON.stringify(v1))
fs.writeFileSync(new URL('./fixtures/', import.meta.url).pathname + 'v1-vacia.json', JSON.stringify({ schemaVersion: 1, config: s.config, entidades: { ...s.entidades, inscripciones: [], propuestas: [] } }))
const mala = structuredClone(v1); mala.entidades.inscripciones[0].franjaId = 'FRA-LUN'
fs.writeFileSync(new URL('./fixtures/', import.meta.url).pathname + 'v1-referencia-inexistente.json', JSON.stringify(mala))
const t = JSON.stringify(s); fs.writeFileSync(new URL('./fixtures/', import.meta.url).pathname + 'v2-truncada.json', t.slice(0, Math.floor(t.length / 2)))
const dup = structuredClone(s); dup.entidades.inscripciones[1].id = 'INS-0001'
fs.writeFileSync(new URL('./fixtures/', import.meta.url).pathname + 'v2-ids-duplicados.json', JSON.stringify(dup))
fs.writeFileSync(new URL('./fixtures/', import.meta.url).pathname + 'desconocida.json', JSON.stringify({ schemaVersion: 9, datos: [] }))
