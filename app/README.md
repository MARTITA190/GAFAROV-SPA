# Gafarov SPA · Lista de espera

Página informativa de un spa urbano de baño ruso, con lista de espera por ritual y franja. La persona elige ritual, franja y sector, revisa, confirma y ve su puesto en la fila («Estás en el puesto 4 de la lista»).

Demo de **una sola sesión de edición**: React + Tailwind CSS + localStorage. Sin backend, cuentas, pagos ni servicios externos. Datos sintéticos con emails `@example.com`.

**Previsualización:** https://claude.ai/artifact/RikiG3X94PoaPHDz6E28F3 (privada: solo la ve quien la creó hasta que se comparta).

## Instalación y ejecución

Requisitos: Node.js 20 o superior y npm.

```bash
npm install
npm run dev            # desarrollo en http://localhost:5173
npm test               # pruebas del motor (Vitest)
npm run build          # build estático en dist/
npm run preview        # sirve dist/ en http://localhost:4173
npm run lint           # oxlint
npm run build:preview  # un solo HTML en dist-artifact/ (para la previsualización)
npm run test:e2e       # pruebas de navegador (ver «Pruebas»)
```

No hay variables de entorno ni credenciales. Las fuentes (Cormorant Garamond y Mulish) se instalan con npm (`@fontsource`) y se sirven desde el propio build: no se cargan recursos externos.

## Qué incluye

- **Sitio:** presentación, catálogo con precios de referencia, horario (12 a 22) y franjas, grilla de espera por ritual y franja con botón «Anotarme», formulario → revisión → confirmación con el puesto como número grande.
- **Panel del spa** (`#panel`): inscripciones con filtros, exportar o copiar CSV, archivar, propuestas de cambio que aprueba otro perfil, indicadores, conciliación, historial de comandos y eventos, copia de seguridad, restauración (con migración v1 → v2), reinicio de la demo y una prueba de fallo de guardado.

## Estructura

```
index.html
package.json
vite.config.js              build normal
vite.artifact.config.js     build de un solo archivo para la previsualización
tailwind.config.js          paleta y tipografías
postcss.config.js
src/
  main.jsx · App.jsx · index.css
  domain/                   reglas puras, sin React
    catalogo.js             catálogo y configuración del briefing
    reglas.js               validaciones y cálculos derivados
    motor.js                ejecutar(estado, comando, reloj)
    persistencia.js         adaptador localStorage, carga, validación, migración, restauración, reinicio
    conciliacion.js         reconstrucción desde eventos y comparación
    exportar.js             filas y CSV según filtros
    reloj.js                reloj inyectable y zona America/Argentina/Buenos_Aires
    semilla.json            semilla fija
    semilla.js              acceso a la semilla y reconstrucción desde antecedentes
    *.test.js               pruebas (Vitest)
  ui/
    useSpa.js               puente entre React y el dominio
    Publico.jsx             sitio, formulario, revisión y confirmación
    Panel.jsx               panel del spa
    comunes.jsx             piezas visuales compartidas
e2e/                        pruebas de navegador (Puppeteer + Chrome) y sus copias de prueba
docs/MODELO.md              modelo detallado
docs/AUDITORIA.md           auditoría contra los criterios, con salidas en docs/auditoria/
```

## Modelo

| Entidad | Id | Relaciones |
|---|---|---|
| Ritual | `RIT-01` … `RIT-05` | — |
| Franja | `FRA-JUE`, `FRA-VIE`, `FRA-SAB`, `FRA-DOM` | — |
| Actor de prueba | `ACT-WEB`, `ACT-REC`, `ACT-COO` | — |
| Inscripción | `INS-0001` … (correlativo, nunca se reutiliza) | → Ritual, → Franja, → Comando origen |
| Propuesta | `PROP-0001` … | → Inscripción y su versión de partida, → creador y decisor |
| Comando | id de operación | → Actor |
| Evento | `EVT-0001` … | → Comando, → Entidad, → Propuesta si es ajuste |

La **cola** es la combinación ritual + franja. No se guarda: se deriva de las inscripciones activas.

**Datos editables:** catálogo (en esta demo no se edita desde la interfaz), los datos de una inscripción (solo con una propuesta aprobada) y el borrador.
**Derivados (nunca se guardan):** largo de cada cola, posición, «Lista completa», próximo correlativo, próxima fecha de la franja, indicadores y totales de conciliación.
**Instantáneas históricas (se congelan al confirmar):** `importeReferenciaUSD`, `catalogoVersion`, `llegada`, el estado anterior y el nuevo de cada evento, y el resultado de cada comando.

## Transiciones

| Desde | Comando | Hacia | Quién | Requisitos |
|---|---|---|---|---|
| Borrador | `inscribir` | Inscripción «En espera» | Cualquier perfil | Campos válidos, email no repetido en la cola, cola con menos de 10, catálogo vigente, revisión esperada igual a la actual |
| En espera | `archivar` | Archivada | Equipo | No estaba archivada |
| — | `proponerCambio` | Propuesta pendiente | Equipo | Inscripción activa, versión de partida vigente, cambio real, motivo, destino válido |
| Pendiente | `decidirPropuesta` (rechazada) | Propuesta rechazada | Equipo, distinto de quien la creó | — |
| Pendiente | `decidirPropuesta` (aprobada) | Propuesta aprobada + ajuste vinculado | Equipo, distinto de quien la creó | Versión sin cambios; destino con lugar y sin el mismo email |

## Reglas que nunca se rompen

1. Una cola tiene como máximo 10 inscripciones activas. Al llegar a 10 muestra «Lista completa» y no acepta más.
2. Un email (sin espacios en los extremos y en minúsculas) aparece una sola vez por cola.
3. La posición es el orden de llegada a esa cola. Las colas son independientes.
4. Cambiar de cola pone a la persona última en la de destino. Nadie cambia de id y las demás conservan su orden.
5. Masaje para dos no tiene sector. Los demás rituales exigen sector femenino o masculino.
6. Nada confirmado o referenciado se borra: archivar lo oculta de listas, contadores y exportación.
7. Los eventos no se reescriben. Una corrección aprobada agrega un ajuste vinculado a su propuesta.
8. Un id de comando produce un solo efecto. Con otros datos se rechaza sin escribir.
9. Con una revisión desactualizada no se escribe nada.
10. Primero se guarda y después se muestra el éxito.
11. Nada se reinicia solo.

## Persistencia

- Una única clave propia en localStorage: **`gafarov_spa`**. Guarda `{ schemaVersion: 2, revision, config, entidades, eventos, comandos }` y, aparte del dominio, el `borrador` del formulario (no cambia la revisión ni ocupa lugar).
- La semilla (`semilla.json`) se carga **solo si la clave no existe**. Se copia tal cual, sin reejecutar sus comandos.
- Cada operación relee la copia guardada, valida entradas, referencias, estado previo y revisión esperada, produce el estado nuevo y lo guarda una vez. Recién después se muestra el éxito.
- Si `setItem` falla, queda el estado anterior, el borrador y el mismo id de operación para reintentar. El reintento guarda una sola vez.
- Si otra pestaña guarda mientras alguien revisa, la revisión avisa «La lista cambió mientras revisabas» y bloquea Confirmar hasta tocar «Actualizar y volver a revisar».
- Si la copia guardada está dañada o es desconocida, la app muestra el error y no carga la semilla.

## Restauración

Panel → Copia de seguridad → «Elegir copia para restaurar».

- Acepta copias v2 y v1. Una v1 se migra a v2 (agrega `revision: 1`, eventos y comandos vacíos) conservando ids y cantidades.
- La copia se valida entera antes de reemplazar nada. Se rechazan las copias de versión desconocida, truncadas, con ids duplicados o con referencias inexistentes. No hay restauración parcial.
- Restaurar pide confirmación y solo reemplaza `gafarov_spa`.

## Reinicio

Panel → Copia de seguridad → «Reiniciar demo». Pide confirmación, borra **solo** la clave `gafarov_spa` (con `removeItem`, nunca `localStorage.clear()`) y recarga. Como la clave ya no existe, vuelve la semilla.

## Pruebas

Resultados del 18/12/2026, en `docs/auditoria/`:

| Qué | Cómo | Resultado |
|---|---|---|
| Motor | `npm test` (Vitest, reloj fijo) | 51 de 51 pasan |
| Navegador | `npm run test:e2e` con `npm run preview` corriendo; Chrome emulando un celular de 360 px | 64 de 64 comprobaciones pasan, sin mensajes en consola |
| Compilación | `npm run build` | Sin errores |
| Lint | `npm run lint` | Sin errores, 7 advertencias (ver `docs/AUDITORIA.md`) |

Para las pruebas de navegador se usa Chrome o Chromium instalado: `CHROME_PATH=/ruta/a/chrome npm run test:e2e`. `BASE_URL` cambia la dirección (por defecto `http://localhost:4173/`).

## Limitaciones

- Demo de una sola sesión de edición. Los datos quedan solo en el localStorage de este navegador: no se sincronizan con otras computadoras ni hay exclusión entre ellas, así que dos computadoras podrían dar el mismo puesto.
- Los perfiles (Visitante, Recepción y Coordinación) son de prueba, no son cuentas ni permisos reales.
- Precios en USD de referencia. No hay cobro, facturación ni cierres.
- Sectores: el briefing dice que usan el baño en días distintos pero no cuáles. No se asignan días.
- En la previsualización de Artifacts el navegador bloquea las descargas: usá «Copiar CSV» y «Copiar copia».
- No se probó en un teléfono real, con lector de pantalla ni dentro de Lovable.
- La entrega por repositorio en GitHub o proyecto en Lovable (criterio 13) está pendiente.
