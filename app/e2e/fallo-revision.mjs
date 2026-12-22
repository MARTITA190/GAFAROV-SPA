// Requiere: `npm run build && npm run preview` en otra terminal, y Google Chrome o Chromium.
// Variables: BASE_URL (por defecto http://localhost:4173/) y CHROME_PATH (por defecto /usr/bin/google-chrome).
import puppeteer from 'puppeteer-core'
import { ejecutar } from '../src/domain/motor.js'
import { relojSistema } from '../src/domain/reloj.js'
const BASE = process.env.BASE_URL || 'http://localhost:4173/'
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'], protocolTimeout: 30000 })
const ctx = await b.createBrowserContext()
const consola = []
const nueva = async (n) => {
  const pg = await ctx.newPage()
  await pg.setViewport({ width: 360, height: 780, isMobile: true })
  pg.on('console', (m) => { if (['error', 'warn'].includes(m.type())) consola.push(`${n}: ${m.text()}`) })
  pg.on('pageerror', (e) => consola.push(`${n}: ${e.message}`))
  await pg.goto(BASE, { waitUntil: 'networkidle0' })
  return pg
}
const espera = (ms = 350) => new Promise((r) => setTimeout(r, ms))
const res = []
const ok = (n, c, d = '') => { const l = `${c ? 'PASA' : 'FALLA'} · ${n}${d ? ' · ' + d : ''}`; res.push(l); console.log(l) }
const btn = async (pg, t) => { const h = (await pg.$$(`xpath///button[contains(., "${t}")]`))[0]; if (h) h.click = () => h.evaluate((e) => e.click()); return h }
const raw = (pg) => pg.evaluate(() => localStorage.getItem('gafarov_spa'))
// Todas las colas con el puesto de cada persona, leídas de lo guardado.
const colas = (pg) => pg.evaluate(() => {
  const o = JSON.parse(localStorage.getItem('gafarov_spa'))
  const g = {}
  for (const i of o.entidades.inscripciones.filter((x) => !x.archivada).sort((a, b) => a.llegada - b.llegada)) (g[`${i.ritualId}/${i.franjaId}`] ||= []).push(i.id)
  return JSON.stringify(g)
})
const grilla = (pg) => pg.$$eval('[data-testid^="celda-"]', (cs) => cs.map((c) => c.innerText.replace(/\n/g, ' ')).join('|'))
const previsto = (pg) => pg.$eval('[data-testid="puesto-previsto"]', (e) => e.innerText)
const confirmarDeshabilitado = async (pg) => (await btn(pg, 'Confirmar')).evaluate((e) => e.disabled)
const completar = async (pg, nombre, email) => {
  await pg.$eval('[data-testid="celda-RIT-04-FRA-SAB"] button', (e) => e.click()); await espera(500)
  await pg.$eval('input[name="sector"][value="femenino"]', (e) => e.click())
  await pg.$eval('#f-nombre', (e) => e.select()); await pg.type('#f-nombre', nombre)
  await pg.$eval('#f-email', (e) => e.select()); await pg.type('#f-email', email)
  await pg.$eval('form button[type="submit"]', (e) => e.click()); await espera()
}

// A. Fallo de guardado: ni estado ni posiciones cambian
const p = await nueva('pestaña1')
await completar(p, 'Fallo Guardado', 'fallo.guardado@example.com')
const a0 = { raw: await raw(p), colas: await colas(p), grilla: await grilla(p), previsto: await previsto(p) }
await p.evaluate(() => { window.__s = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('cuota excedida (forzada)', 'QuotaExceededError') } })
for (const intento of [1, 2]) {
  await (await btn(p, intento === 1 ? 'Confirmar' : 'Reintentar')).click(); await espera()
  ok(`Fallo de guardado, intento ${intento}: lo guardado no cambia`, (await raw(p)) === a0.raw)
  ok(`Fallo de guardado, intento ${intento}: ninguna cola ni posición cambia`, (await colas(p)) === a0.colas, a0.colas)
  ok(`Fallo de guardado, intento ${intento}: la grilla no cambia`, (await grilla(p)) === a0.grilla)
  ok(`Fallo de guardado, intento ${intento}: sigue en la revisión con el mismo puesto previsto`, (await previsto(p)) === a0.previsto, `puesto previsto ${a0.previsto}`)
}
const aviso = await p.$eval('#anotarme [role="alert"]', (e) => e.innerText.replace(/\n+/g, ' '))
ok('Fallo de guardado: el aviso explica que no se cambió nada', /No se cambió nada/.test(aviso), aviso)
await p.reload({ waitUntil: 'networkidle0' })
ok('Fallo de guardado: tras recargar, el estado sigue igual', (await colas(p)) === a0.colas && (await grilla(p)) === a0.grilla)
ok('Fallo de guardado: el borrador sigue con los datos', (await p.$eval('#f-nombre', (e) => e.value)) === 'Fallo Guardado')
await p.$eval('form button[type="submit"]', (e) => e.click()); await espera()
await (await btn(p, 'Confirmar')).click(); await espera()
const pf = await p.$eval('[data-testid="confirmacion"]', (e) => e.innerText.match(/puesto (\d+) de la lista/)[1])
ok('Con el guardado restablecido se confirma una sola vez en el puesto previsto', pf === a0.previsto && JSON.parse(await raw(p)).entidades.inscripciones.filter((i) => i.email === 'fallo.guardado@example.com').length === 1, `puesto ${pf}`)
await (await btn(p, 'Anotar a otra persona')).click(); await espera()

// B. Revisión obsoleta detectada sola (otra pestaña confirma)
await completar(p, 'Pestaña Uno', 'pestana.uno@example.com')
const b0 = await previsto(p)
const p2 = await nueva('pestaña2')
await completar(p2, 'Pestaña Dos', 'pestana.dos@example.com')
await (await btn(p2, 'Confirmar')).click(); await espera()
await espera(400)
const obs = await p.$eval('#anotarme', (e) => e.innerText)
ok('Revisión obsoleta: avisa sola que la lista cambió', /La lista cambió mientras revisabas/.test(obs))
ok('Revisión obsoleta: Confirmar queda deshabilitado', await confirmarDeshabilitado(p))
ok('Revisión obsoleta: el puesto previsto no cambia solo', (await previsto(p)) === b0, `sigue en ${b0}`)
const antesB = await raw(p)
await (await btn(p, 'Confirmar')).evaluate((e) => e.click()); await espera()
ok('Revisión obsoleta: intentar confirmar no escribe nada', (await raw(p)) === antesB)
await (await btn(p, 'Actualizar y volver a revisar')).evaluate((e) => e.click()); await espera()
const b1 = await previsto(p)
ok('Al actualizar: el puesto previsto se recalcula y Confirmar se habilita', Number(b1) === Number(b0) + 1 && !(await confirmarDeshabilitado(p)), `${b0} → ${b1}`)
await (await btn(p, 'Confirmar')).click(); await espera()
const pb = await p.$eval('[data-testid="confirmacion"]', (e) => e.innerText.match(/puesto (\d+) de la lista/)[1])
ok('Tras volver a revisar se confirma en el puesto actualizado', pb === b1, `puesto ${pb}`)
await (await btn(p, 'Anotar a otra persona')).click(); await espera()

// C. Carrera: el aviso de la otra pestaña no llega antes de confirmar (el motor detecta el conflicto)
await completar(p, 'Carrera Uno', 'carrera.uno@example.com')
const c0 = await previsto(p)
// Otra computadora/pestaña guarda sin que esta reciba aviso: se escribe en la misma pestaña (no dispara el evento storage).
{
  const actual = JSON.parse(await raw(p)); const { borrador, ...dominio } = actual
  const r = ejecutar(dominio, { id: 'CMD-CARRERA', tipo: 'inscribir', actor: 'ACT-WEB', revisionEsperada: dominio.revision,
    datos: { ritualId: 'RIT-04', franjaId: 'FRA-SAB', sector: 'femenino', nombre: 'Carrera Dos', email: 'carrera.dos@example.com', catalogoVersion: dominio.config.catalogoVersion } }, relojSistema)
  await p.evaluate((t) => localStorage.setItem('gafarov_spa', t), JSON.stringify({ ...r.estado, borrador }))
}
const antesC = await raw(p)
ok('Carrera: la pestaña no se enteró y Confirmar sigue habilitado', !(await confirmarDeshabilitado(p)))
await (await btn(p, 'Confirmar')).click(); await espera()
ok('Carrera: al confirmar, el motor rechaza por revisión vieja y no escribe', (await raw(p)) === antesC)
ok('Carrera: aparece el aviso y Confirmar se deshabilita', /La lista cambió mientras revisabas/.test(await p.$eval('#anotarme', (e) => e.innerText)) && await confirmarDeshabilitado(p))
await (await btn(p, 'Actualizar y volver a revisar')).evaluate((e) => e.click()); await espera()
const c1 = await previsto(p)
await (await btn(p, 'Confirmar')).click(); await espera()
const pc = await p.$eval('[data-testid="confirmacion"]', (e) => e.innerText.match(/puesto (\d+) de la lista/)[1])
ok('Carrera: tras actualizar se confirma en el puesto correcto', Number(c1) === Number(c0) + 1 && pc === c1, `${c0} → ${c1}, confirmado ${pc}`)
const fin = JSON.parse(await raw(p))
ok('Sin duplicados: cada email aparece una vez', new Set(fin.entidades.inscripciones.map((i) => i.email)).size === fin.entidades.inscripciones.length)
ok('Ancho a 360 px', (await p.evaluate(() => document.documentElement.scrollWidth)) <= 360)
ok('Consola sin errores ni advertencias', consola.length === 0, consola.join(' | '))
await b.close()
if (res.some((l) => l.startsWith('FALLA'))) process.exit(1)
