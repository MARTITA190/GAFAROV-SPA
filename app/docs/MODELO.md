# Gafarov SPA · Etapas 1 y 2: modelo y motor de reglas

Demo de una sola sesión de edición, sin backend ni sincronización ni exclusión entre computadoras: todo el estado vive en `localStorage`, en una única clave propia: `gafarov_spa`. El borrador va en la misma clave, fuera del dominio.

## Supuestos (marcados para revisar)

1. **Sector sin días asignados.** El briefing dice que los sectores usan el baño en días distintos, pero no dice cuáles. No se asignan: la persona elige el sector y la cola sigue siendo ritual + franja.
2. **Sin horario por franja.** Solo se muestra el horario general de 12 a 22. El límite inclusivo de las pruebas de reloj es el cierre (22:00).
3. **Campos del formulario:** solo ritual, franja, sector (si aplica), nombre y email. No agregué teléfono ni comentarios porque el briefing no los pide.
4. **Perfiles locales de prueba:** Visitante (web), Recepción y Coordinación. No son autenticación.
5. **Sin cierres:** el proyecto no tiene cierres de caja ni de jornada, así que la semilla no carga cierre ni ajuste de cierre.
6. **Paleta y tipografía** definidas por Marta: #6B3E26, #B87333, #F5EFE6, #24303A, #8FA9A0 y #FFFFFF; títulos Cormorant Garamond y textos Mulish, empaquetadas localmente.

## Entidades, ids y relaciones

| Entidad | Id | Editable | Relaciones |
|---|---|---|---|
| Ritual | `RIT-01`…`RIT-05` | Catálogo (nombre, duración, precio USD, `conSector`) | — |
| Franja | `FRA-JUE`, `FRA-VIE`, `FRA-SAB`, `FRA-DOM` | Etiqueta, día de la semana | — |
| Actor (perfil de prueba) | `ACT-WEB`, `ACT-REC`, `ACT-COO` | Nombre, rol (`publico` / `equipo`) | — |
| Inscripción | `INS-0001`… (correlativo, nunca se reutiliza) | nombre, franja, sector (solo vía propuesta aprobada) | → Ritual, → Franja, → Comando origen |
| Propuesta | `PROP-0001`… | cambios, motivo | → Inscripción (+ versión de partida), → Actor creador / decisor |
| Comando | id de operación (lo genera el borrador al pasar a revisión) | — (inmutable) | → Actor |
| Evento | `EVT-0001`… | — (inmutable) | → Comando, → Entidad, → Propuesta (si es ajuste) |
| Borrador | `BOR-…` temporal | Todos sus campos | No ocupa lugar ni consume número `INS-` |

**Cola** = combinación ritual + franja. No es una entidad guardada: se deriva filtrando inscripciones activas.

## Dato editable · cálculo derivado · instantánea histórica

- **Editable:** catálogo, campos de la inscripción (por propuesta aprobada), borrador.
- **Derivado (nunca se guarda):** largo de cada cola, posición, «Lista completa», próximo correlativo, próxima fecha de la franja, indicadores, totales de conciliación.
- **Instantánea histórica (se congela al confirmar):** `importeReferenciaUSD`, `catalogoVersion`, `llegada` (revisión en que entró a la cola), `estadoAnterior`/`estadoNuevo` de cada evento, resultado devuelto por cada comando.

No hay contadores independientes: el largo y el correlativo se recalculan desde los registros.

## Transiciones válidas

| Desde | Comando | Hacia | Quién | Requisitos |
|---|---|---|---|---|
| (borrador) | `inscribir` | Inscripción «En espera» | Cualquier perfil | Campos válidos, email no repetido en esa cola, cola < 10, catálogo vigente, revisión esperada = actual |
| En espera | `archivar` | Archivada (oculta de listas y contadores) | Equipo | No archivada antes |
| — | `proponerCambio` | Propuesta pendiente | Equipo | Inscripción activa, versión de partida = actual, cambio real, motivo, destino válido |
| Pendiente | `decidirPropuesta` rechazada | Propuesta rechazada | Equipo, distinto del creador | — |
| Pendiente | `decidirPropuesta` aprobada | Propuesta aprobada + ajuste vinculado en la inscripción | Equipo, distinto del creador | Versión de la inscripción sin cambios, destino con lugar y sin email repetido |

Desde esta página el único estado de la inscripción es «En espera». Nada vuelve atrás y nada se reinicia solo.

## Reglas que nunca se rompen

1. Una cola tiene como máximo 10 inscripciones activas.
2. Un email (sin espacios en los extremos, en minúsculas) aparece una sola vez por cola activa.
3. La posición es el orden de llegada a esa cola. Las colas son independientes entre sí.
4. Mover una inscripción la pone última en la cola de destino; el resto conserva su orden y su id.
5. El ritual para dos no tiene sector; los demás exigen elegir sector femenino o masculino.
6. Ningún registro confirmado o referenciado se borra físicamente; archivar lo oculta.
7. Los eventos no se reescriben: una corrección agrega un evento de ajuste vinculado a su propuesta.
8. Un id de comando produce un solo efecto. Con otros datos, se rechaza sin escribir.
9. Revisión desactualizada = conflicto, sin escritura.
10. Primero se guarda, después se muestra éxito. Si el guardado falla, el estado anterior queda igual.

## Motor de reglas (fuera de los componentes)

`src/domain/`:

- `catalogo.js` · catálogo y configuración del briefing.
- `reglas.js` · validaciones y cálculos puros (colas, posición, duplicados, indicadores con «Sin datos»).
- `motor.js` · `ejecutar(estado, comando, reloj)`: idempotencia → revisión esperada → validación → nuevo estado con evento y registro de comando. Función pura.
- `persistencia.js` · adaptador de `localStorage`, carga con semilla solo si falta la clave, validación completa, migración v1 → v2, `persistir` (guarda una vez o devuelve el estado anterior).
- `conciliacion.js` · reconstruye las colas desde los eventos y las compara con la ficha y la exportación; además cruza comandos con eventos (cada aplicado con su evento, ningún rechazado con eventos, revisiones consecutivas). Si algo no coincide, explica la diferencia. Sin facturación ni cierres.
- `exportar.js` · filas y CSV según filtros.
- `reloj.js` · reloj inyectable (`relojFijo`) y cálculos en zona `America/Argentina/Buenos_Aires`.

## Semilla

Archivo fijo `semilla.json`: se copia tal cual cuando falta la clave, sin reejecutar comandos. Una prueba comprueba que coincide con lo que explican sus antecedentes. 5 comandos aplicados (revisiones 1 a 5): 3 inscripciones en Tradiciones rusas · sábado tarde, 1 en Vapor aromático grupal · jueves tarde y 1 en Masaje para dos · domingo tarde. 1 comando rechazado sin evento (email repetido). 2 propuestas: `PROP-0001` pendiente y `PROP-0002` rechazada, creadas por Recepción y decididas por Coordinación. Todos los emails son `@example.com`.

## Pruebas (51, todas pasan)

`npm test` · cubren el caso de aceptación (puesto 4), emails con mayúsculas y espacios, «Lista completa» a los 10, sector obligatorio salvo en el ritual para dos, colas independientes A/B con reintento, mismo id con iguales y distintos datos, revisión desactualizada, fallo del adaptador y reintento, migración v1 válida e inválida, copia corrupta sin re-siembra, límite inclusivo de las 22:00 con reloj fijo, «Sin datos» con denominador cero y conciliación (incluida la diferencia documentada de una copia v1). `cambios.test.js` cubre el cambio de cola: destino lleno, email repetido en destino, orden conservado, ids sin renumerar y propuesta desactualizada.
