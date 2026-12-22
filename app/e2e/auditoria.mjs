// Requiere: `npm run build && npm run preview` en otra terminal, y Google Chrome o Chromium.
// Variables: BASE_URL (por defecto http://localhost:4173/) y CHROME_PATH (por defecto /usr/bin/google-chrome).
import puppeteer from 'puppeteer-core'
const BASE = process.env.BASE_URL || 'http://localhost:4173/'
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { console.log(globalThis.__res?.join('\n')); console.log('ERROR', e.message); process.exit(1) })
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.createBrowserContext()
const p = await ctx.newPage()
await p.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true })
const consola = []
const escuchar = (pg, n) => {
  pg.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) consola.push(`${n} ${m.type()}: ${m.text()}`) })
  pg.on('pageerror', (e) => consola.push(`${n} pageerror: ${e.message}`))
}
escuchar(p, 'pestaña1')
const espera = (ms = 300) => new Promise((r) => setTimeout(r, ms))
const res = []
globalThis.__res = res
const ok = (nombre, cond, detalle = '') => { res.push(`${cond ? 'PASA' : 'FALLA'} · ${nombre}${detalle ? ' · ' + detalle : ''}`) }
const btn = async (pg, txt, scope = '') => (await pg.$$(`xpath/${scope}//button[contains(., "${txt}")]`))[0]
const celda = (pg, r, f) => pg.$eval(`[data-testid="celda-${r}-${f}"]`, (e) => e.innerText.replace(/\n/g, ' '))
const guardado = (pg) => pg.evaluate(() => localStorage.getItem('gafarov_spa'))
const dom = (pg) => pg.evaluate(() => { const o = JSON.parse(localStorage.getItem('gafarov_spa')); return { rev: o.revision, ins: o.entidades.inscripciones.length, cmd: o.comandos.length } })
const ancho = (pg) => pg.evaluate(() => document.documentElement.scrollWidth)
const anchos = {}
const irA = async (pg, h) => { await pg.evaluate((x) => { location.hash = x }, h); await espera() }

// 1. Carga inicial, semilla y ancho
await p.goto(BASE, { waitUntil: 'networkidle0' })
anchos.inicio = await ancho(p)
ok('Semilla cargada solo con la clave propia', JSON.stringify(await p.evaluate(() => Object.keys(localStorage))) === '["gafarov_spa"]')
ok('Grilla inicial Tradiciones rusas · sábado', (await celda(p, 'RIT-04', 'FRA-SAB')).includes('3 de 10'), await celda(p, 'RIT-04', 'FRA-SAB'))

// 2. Flujo completo solo con teclado
let tabs = 0
while (tabs < 80) {
  await p.keyboard.press('Tab'); tabs++
  const t = await p.evaluate(() => document.activeElement.getAttribute('aria-label') || '')
  if (t.includes('Tradiciones rusas, Sábado tarde')) break
}
const focoVisible = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none')
ok('Teclado: llega al botón Anotarme de Tradiciones rusas · sábado', tabs < 80, `${tabs} tabulaciones; foco visible: ${focoVisible}`)
await p.keyboard.press('Enter'); await espera(500)
ok('Teclado: el foco pasa al sector', (await p.evaluate(() => document.activeElement.id)) === 'f-sector')
await p.keyboard.press('Space')
await p.keyboard.press('Tab'); await p.keyboard.press('Tab') // franja → nombre
await p.keyboard.type('Clienta Teclado')
await p.keyboard.press('Tab'); await p.keyboard.type('clienta.teclado@example.com')
await p.keyboard.press('Enter'); await espera()
ok('Teclado: Enter abre la revisión', (await p.$eval('#t-anotarme', (e) => e.innerText)) === 'Revisá antes de confirmar')
ok('Revisión: el contador no cambia antes de confirmar', (await celda(p, 'RIT-04', 'FRA-SAB')).includes('3 de 10'))
anchos.revision = await ancho(p)
await p.keyboard.press('Tab'); await p.keyboard.press('Tab')
ok('Teclado: el foco llega a Confirmar', (await p.evaluate(() => document.activeElement.innerText)) === 'Confirmar')
await p.keyboard.press('Enter'); await espera()
const conf = await p.$eval('[data-testid="confirmacion"]', (e) => e.innerText)
ok('Criterio 1: «Estás en el puesto 4 de la lista»', conf.includes('Estás en el puesto 4 de la lista'))
anchos.confirmacion = await ancho(p)
ok('Criterio 2: la grilla sube a 4 al confirmar', (await celda(p, 'RIT-04', 'FRA-SAB')).includes('4 de 10'))
await p.reload({ waitUntil: 'networkidle0' })
ok('Criterio 2: sigue en 4 al recargar', (await celda(p, 'RIT-04', 'FRA-SAB')).includes('4 de 10'))

// 3. Email duplicado normalizado
await (await p.$('[data-testid="celda-RIT-04-FRA-SAB"] button')).click(); await espera(500)
await p.click('input[name="sector"][value="femenino"]')
await p.type('#f-nombre', 'Otra'); await p.type('#f-email', '   CLIENTA.Teclado@EXAMPLE.com  ')
await p.click('form button[type="submit"]'); await espera()
const dupMsg = await p.$eval('#e-email', (e) => e.innerText).catch(() => '')
ok('Criterio 3: email repetido con mayúsculas y espacios se rechaza', /ya está anotado/.test(dupMsg), dupMsg)
ok('Criterio 3: lo escrito se conserva', (await p.$eval('#f-email', (e) => e.value)).includes('CLIENTA'))

// 4. Sector condicional
await p.select('#f-ritualId', 'RIT-05'); await espera()
const sinSector = !(await p.$('input[name="sector"]'))
await p.select('#f-ritualId', 'RIT-01'); await espera()
const vuelve = !!(await p.$('input[name="sector"]'))
const vacio = !(await p.$('input[name="sector"]:checked'))
ok('Criterio 4: el sector desaparece con Masaje para dos y vuelve al cambiar', sinSector && vuelve, `vuelve vacío: ${vacio}`)

// 5. Doble clic en Confirmar (mismo comando dos veces)
await p.select('#f-ritualId', 'RIT-03'); await p.click('input[name="sector"][value="femenino"]'); await p.select('#f-franjaId', 'FRA-VIE')
await p.$eval('#f-email', (e) => { e.value = '' }); await p.type('#f-email', 'x'); // dispara onChange
await p.$eval('#f-email', (e) => e.select()); await p.type('#f-email', 'doble@example.com')
await p.click('form button[type="submit"]'); await espera()
const antesDoble = await dom(p)
const bConf = await btn(p, 'Confirmar')
await bConf.click({ count: 2 }); await espera()
const despuesDoble = await dom(p)
ok('Criterio 8: doble clic en Confirmar crea una sola inscripción', despuesDoble.ins === antesDoble.ins + 1 && despuesDoble.cmd === antesDoble.cmd + 1, `${antesDoble.ins} → ${despuesDoble.ins} inscripciones`)
await (await btn(p, 'Anotar a otra persona')).click(); await espera()

// 6. Fallo real de setItem (QuotaExceededError del navegador) antes del commit, y reintento
await (await p.$('[data-testid="celda-RIT-02-FRA-VIE"] button')).click(); await espera(500)
await p.click('input[name="sector"][value="masculino"]'); await p.type('#f-nombre', 'Fallo Real'); await p.type('#f-email', 'fallo.real@example.com')
await p.click('form button[type="submit"]'); await espera()
const antesFallo = await guardado(p)
await p.evaluate(() => {
  window.__setItem = Storage.prototype.setItem
  Storage.prototype.setItem = function () { throw new DOMException('Se excedió la cuota (forzado en la auditoría)', 'QuotaExceededError') }
})
await (await btn(p, 'Confirmar')).click(); await espera()
const alerta = await p.$eval('#anotarme [role="alert"]', (e) => e.innerText).catch(() => '')
ok('Criterio 10: con setItem fallando no se guarda nada', (await guardado(p)) === antesFallo, alerta.split('\n')[0])
ok('Criterio 10: la grilla no cambia tras el fallo', (await celda(p, 'RIT-02', 'FRA-VIE')).includes('0 de 10'))
ok('Criterio 10: queda en la revisión con los datos', (await p.$eval('#t-anotarme', (e) => e.innerText)) === 'Revisá antes de confirmar')
await (await btn(p, 'Reintentar')).click(); await espera()
ok('Criterio 10: reintentar mientras sigue fallando tampoco escribe', (await guardado(p)) === antesFallo)
await p.evaluate(() => { Storage.prototype.setItem = window.__setItem })
await (await btn(p, 'Reintentar')).click(); await espera()
const cmdsFallo = await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('gafarov_spa')); return o.entidades.inscripciones.filter((i) => i.email === 'fallo.real@example.com').length })
ok('Criterio 10: el reintento guarda una sola vez', cmdsFallo === 1 && !!(await p.$('[data-testid="confirmacion"]')))
await (await btn(p, 'Anotar a otra persona')).click(); await espera()

// 7. Revisión desactualizada con dos pestañas
await (await p.$('[data-testid="celda-RIT-01-FRA-JUE"] button')).click(); await espera(500)
await p.click('input[name="sector"][value="masculino"]'); await p.type('#f-nombre', 'Pestaña Uno'); await p.type('#f-email', 'pestana.uno@example.com')
await p.click('form button[type="submit"]'); await espera()
const p2 = await ctx.newPage(); escuchar(p2, 'pestaña2')
await p2.setViewport({ width: 360, height: 780, isMobile: true })
await p2.goto(BASE, { waitUntil: 'networkidle0' })
await (await p2.$('[data-testid="celda-RIT-01-FRA-JUE"] button')).click(); await espera(500)
await p2.click('input[name="sector"][value="masculino"]'); await p2.$eval('#f-nombre', (e) => e.select()); await p2.type('#f-nombre', 'Pestaña Dos')
await p2.$eval('#f-email', (e) => e.select()); await p2.type('#f-email', 'pestana.dos@example.com')
await p2.click('form button[type="submit"]'); await espera()
await (await btn(p2, 'Confirmar')).click(); await espera()
const pos2 = await p2.$eval('[data-testid="confirmacion"]', (e) => e.innerText.match(/puesto (\d+) de la lista/)[1])
await p2.close()
const antesConflicto = await guardado(p)
await (await btn(p, 'Confirmar')).evaluate((e) => e.click()); await espera() // Confirmar está deshabilitado: no debe pasar nada
const msgConf = await p.$eval('#anotarme', (e) => e.innerText).catch(() => '')
ok('Criterio 9: revisión desactualizada da aviso explícito y bloquea Confirmar', /La lista cambió mientras revisabas/.test(msgConf) && await (await btn(p, 'Confirmar')).evaluate((e) => e.disabled))
ok('Criterio 9: con la revisión desactualizada no se escribe nada', (await guardado(p)) === antesConflicto)
await (await btn(p, 'Actualizar y volver a revisar')).click(); await espera()
const prev = await p.$eval('#anotarme .tarjeta', (e) => e.innerText.match(/puesto (\d+)/)[1])
await (await btn(p, 'Confirmar')).click(); await espera()
const pos1 = await p.$eval('[data-testid="confirmacion"]', (e) => e.innerText.match(/puesto (\d+) de la lista/)[1])
ok('Criterio 9: tras volver a revisar se confirma con la posición actualizada', pos2 === '1' && prev === '2' && pos1 === '2', `pestaña 2: puesto ${pos2}; pestaña 1: previsto ${prev}, confirmado ${pos1}`)
await (await btn(p, 'Anotar a otra persona')).click(); await espera()

// 8. Capacidad 10
let llenas = Number((await celda(p, 'RIT-04', 'FRA-SAB')).match(/(\d+) de 10/)[1])
while (llenas < 10) {
  await (await p.$('[data-testid="celda-RIT-04-FRA-SAB"] button')).click(); await espera(400)
  await p.click('input[name="sector"][value="femenino"]')
  await p.$eval('#f-nombre', (e) => e.select()); await p.type('#f-nombre', `Persona ${llenas}`)
  await p.$eval('#f-email', (e) => e.select()); await p.type('#f-email', `persona${llenas}@example.com`)
  await p.click('form button[type="submit"]'); await espera()
  await (await btn(p, 'Confirmar')).click(); await espera()
  await (await btn(p, 'Anotar a otra persona')).click(); await espera()
  llenas++
}
const c10 = await celda(p, 'RIT-04', 'FRA-SAB')
const deshab = await p.$eval('[data-testid="celda-RIT-04-FRA-SAB"] button', (e) => e.disabled)
await p.select('#f-ritualId', 'RIT-04')
const opt = await p.$eval('#f-franjaId option[value="FRA-SAB"]', (o) => `${o.disabled} ${o.textContent}`)
ok('Criterio 5: a las 10 muestra «Lista completa» y bloquea', c10.includes('Lista completa') && deshab && opt.startsWith('true'), `${c10} · selector: ${opt}`)

// 9. Panel: historial, ajuste vinculado, conciliación, indicadores
await irA(p, 'panel')
anchos.panel = await ancho(p)
await (await btn(p, 'Rechazar', '//li[.//p[contains(., "PROP-0001")]]')) // existe
await p.select('#p-actor', 'ACT-COO'); await espera()
await (await btn(p, 'Aprobar', '//li[.//p[contains(., "PROP-0001")]]')).click(); await espera()
await p.$$eval('details', (ds) => ds.forEach((d) => (d.open = true)))
const hist = await p.$eval('#t-hist', (e) => e.closest('section').innerText)
ok('Criterio 11: el ajuste queda vinculado a su propuesta con antes y después', /InscripcionMovida · INS-0003/.test(hist) && /ajuste de PROP-0001/.test(hist) && /Antes: ritualId: RIT-02 · franjaId: FRA-JUE/.test(hist))
ok('Criterio 11: el evento de alta original sigue intacto', /EVT-0003 · InscripcionCreada · INS-0003/.test(hist))
const conc = await p.$eval('#t-conc', (e) => e.closest('section').innerText)
ok('Criterio 12: conciliación desde eventos coincide con ficha y exportación', conc.includes('Todo coincide'), conc.split('\n').filter((l) => /Ficha|Comandos|filtros/.test(l)).join(' / '))
const ind = await p.$eval('#t-ind', (e) => e.closest('section').innerText.replace(/\n+/g, ' | '))
res.push(`INFO · Indicadores en ese momento de la prueba: ${ind}`)

// 10. Restauraciones inválidas: no tocan el estado
const subir = async (archivo) => { const input = await p.$('#t-resp ~ div input[type="file"]'); await input.uploadFile(archivo); await espera(500) }
for (const f of ['v2-truncada', 'v1-referencia-inexistente', 'v2-ids-duplicados', 'desconocida']) {
  const antes = await guardado(p)
  await subir(new URL(`./fixtures/${f}.json`, import.meta.url).pathname)
  const msg = await p.$eval('#t-resp ~ div [role="alert"]', (e) => e.innerText).catch(() => '')
  ok(`Criterio 10: copia inválida (${f}) se rechaza sin restaurar nada`, /Copia rechazada/.test(msg) && (await guardado(p)) === antes, msg.split('\n').slice(1).join(' '))
}
// 11. Migración v1 válida: pide confirmación, conserva ids y cantidades
await subir(new URL('./fixtures/v1-valida.json', import.meta.url).pathname)
const pregunta = await p.$eval('#t-resp ~ div [role="status"]', (e) => e.innerText).catch(() => '')
const sinCambio = JSON.parse(await guardado(p)).revision
await (await btn(p, 'Sí, restaurar')).click(); await espera()
const mig = JSON.parse(await guardado(p))
ok('Criterio 10: restaurar pide confirmación antes de escribir', /¿Restaurar esta copia\?/.test(pregunta) && sinCambio > 1, pregunta.split('\n').slice(1).join(' '))
ok('Criterio 10: migración v1 → v2 conserva ids y cantidades', mig.schemaVersion === 2 && mig.revision === 1 && mig.eventos.length === 0 && mig.comandos.length === 0 && mig.entidades.inscripciones.map((i) => i.id).join() === 'INS-0001,INS-0002,INS-0003,INS-0004,INS-0005' && mig.entidades.propuestas.length === 2)
const concMig = await p.$eval('#t-conc', (e) => e.closest('section').innerText)
ok('Criterio 12: tras migrar v1 la diferencia se documenta, no se muestra cero', /Hay diferencias/.test(concMig) && /copia v1 migrada/.test(concMig))
// 12. «Sin datos» con denominador cero
await subir(new URL('./fixtures/v1-vacia.json', import.meta.url).pathname); await (await btn(p, 'Sí, restaurar')).click(); await espera()
const indVacio = await p.$$eval('#t-ind ~ div dl > div', (ds) => ds.map((d) => d.innerText.replace(/\n+/g, ': ')))
ok('Criterio 12: sin datos aplicables muestra «Sin datos», no 0 % ni promedio 0', indVacio.filter((t) => t.endsWith('Sin datos')).length === 3 && !indVacio.some((t) => /: 0 %$|: 0$/.test(t) && !t.startsWith('Listas con gente')), indVacio.join(' · '))

// 13. Copia guardada dañada: no se re-siembra
await p.evaluate(() => localStorage.setItem('gafarov_spa', '{"schemaVersion":2,"revision":'))
await p.reload({ waitUntil: 'networkidle0' })
const pant = await p.$eval('main', (e) => e.innerText)
anchos.error = await ancho(p)
ok('Copia guardada dañada: muestra el error y no re-siembra', /No pudimos leer los datos guardados/.test(pant) && (await guardado(p)) === '{"schemaVersion":2,"revision":')

// 14. Reiniciar: pide confirmación, borra solo la clave propia y vuelve la semilla
await p.evaluate(() => localStorage.setItem('otra-app', 'no tocar'))
await (await btn(p, 'Reiniciar demo')).click(); await espera()
const pide = await p.$eval('main', (e) => e.innerText)
ok('Reiniciar pide confirmación y no borra antes', /¿Reiniciar la demo\?/.test(pide) && (await guardado(p)) === '{"schemaVersion":2,"revision":')
await (await btn(p, 'Sí, reiniciar')).click(); await espera(1500)
const tras = await p.evaluate(() => ({ claves: Object.keys(localStorage).sort(), otra: localStorage.getItem('otra-app'), rev: JSON.parse(localStorage.getItem('gafarov_spa')).revision }))
ok('Reiniciar borra solo «gafarov_spa» y vuelve la semilla', tras.otra === 'no tocar' && tras.rev === 5 && (await celda(p, 'RIT-04', 'FRA-SAB')).includes('3 de 10'), JSON.stringify(tras))

res.push(`INFO · Ancho de página a 360 px: ${JSON.stringify(anchos)}`)
ok('Criterio 6: ninguna vista supera 360 px', Object.values(anchos).every((w) => w <= 360))
const ruido = consola.filter((c) => !/Se excedió la cuota/.test(c))
ok('Consola sin errores ni advertencias', ruido.length === 0, ruido.join(' | ') || `${consola.length} mensaje(s) en consola durante toda la prueba`)
console.log(res.join('\n'))
await b.close()
if (res.some((l) => l.startsWith('FALLA'))) process.exit(1)
