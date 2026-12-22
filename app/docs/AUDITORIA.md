# Auditoría contra el briefing · 18/12/2026

Todo lo que figura acá se ejecutó en esta fecha. Las salidas completas están en `docs/auditoria/`.

## Qué se ejecutó

| Prueba | Herramienta | Resultado |
|---|---|---|
| Motor de reglas (reloj fijo `2026-12-18T13:00:00Z`) | Vitest, 5 archivos | **51 de 51 pasan** (`auditoria/vitest.txt`) |
| Compilación | `vite build` | Compila sin errores (`auditoria/build.txt`) |
| Lint | `oxlint src` | 0 errores, 7 advertencias (ver abajo) |
| Flujo en navegador | Chrome headless, ventana de 360 × 780 emulando celular: `e2e/auditoria.mjs` y `e2e/fallo-revision.mjs` | **64 de 64 comprobaciones pasan**, 0 mensajes en consola (`auditoria/navegador.txt`) |

## Criterios de aceptación

| # | Criterio | Motor (Vitest) | Navegador |
|---|---|---|---|
| 1 | Posición al confirmar | Puesto 4 en Tradiciones rusas · sábado | «Estás en el puesto 4 de la lista» |
| 2 | Largo sube y persiste | — | 3 → 4 al confirmar y sigue 4 al recargar |
| 3 | Email duplicado normalizado | Mayúsculas y espacios | `   CLIENTA.Teclado@EXAMPLE.com  ` rechazado, lo escrito se conserva |
| 4 | Sector condicional | Obligatorio salvo ritual para dos | Desaparece con Masaje para dos y vuelve vacío |
| 5 | Tope 10 | 11.ª rechazada con «Lista completa» | Grilla «Lista completa», botón y opción deshabilitados |
| 6 | 360 px | — | Inicio, revisión, confirmación, panel y pantalla de error: 360 px de ancho, sin desborde |
| 7 | Colas independientes A/B | Nueva en B = puesto 1; reintento sin duplicar ni alterar A | — |
| 8 | Mismo id de comando | Mismo resultado sin duplicar; con otros datos se rechaza sin escribir | Doble clic en Confirmar = 1 inscripción |
| 9 | Revisión desactualizada | Conflicto sin escritura | Si otra pestaña confirma, la revisión avisa sola y bloquea Confirmar; nada escrito; al actualizar, puesto recalculado. Si el aviso no llega (carrera), el motor rechaza por revisión vieja sin escribir y aparece el mismo aviso |
| 10 | Fallo de guardado, migración, copia inválida | Adaptador que falla, reintento único, v1 válida e inválidas | `setItem` real reemplazado para lanzar `QuotaExceededError`: nada escrito, datos y revisión conservados, reintento guarda una vez. Copias truncada, con referencia inexistente, con ids duplicados y de versión desconocida: rechazadas sin tocar nada. v1 válida: pide confirmación, conserva ids y cantidades. Copia guardada dañada: muestra error y no re-siembra |
| 11 | Historial y ajustes vinculados | Eventos previos intactos; ajuste con antes y después | Historial: `InscripcionMovida` con «ajuste de PROP-0001», antes FRA-JUE; alta original intacta |
| 12 | Conciliación y «Sin datos» | Eventos = ficha = exportación; diferencia documentada tras migrar v1; «Sin datos» con denominador 0 | «Todo coincide» (16 en espera, 17 comandos aplicados, 1 rechazado, 18 eventos); tras migrar v1, «Hay diferencias» explicado; con copia vacía, 3 indicadores en «Sin datos» |
| 13 | Repositorio o Lovable compartido | — | **Pendiente** |

Teclado: desde el inicio, 21 tabulaciones llegan al botón «Anotarme» de Tradiciones rusas · sábado con foco visible; el resto del flujo (sector, nombre, email, revisión, confirmar) se completó solo con teclado.

## Fallo de guardado y revisión obsoleta (segunda pasada)

`e2e/fallo-revision.mjs`, 25 de 25: con `setItem` fallando dos veces seguidas no cambian lo guardado, ninguna cola ni posición, la grilla ni el puesto previsto; tras recargar todo sigue igual y el borrador conserva los datos; al restablecer, se confirma una sola vez en el puesto previsto. Revisión obsoleta detectada sola y también en carrera.

Cambio hecho: la revisión ahora fija el puesto previsto al revisar, muestra «La lista cambió mientras revisabas» y deshabilita Confirmar hasta «Actualizar y volver a revisar».

## Errores encontrados y corregidos en esta auditoría

1. **Foco tras «Anotarme» con teclado.** En rituales con sector, el foco se quedaba en el botón de la grilla porque el campo de sector todavía no existía. Ahora el foco se mueve después de dibujar el campo.
2. Lint: se quitaron importaciones sin uso y una lectura de `ref` durante el render.

## Advertencias de lint que quedan (no son errores)

- 5 × `only-export-components` en `comunes.jsx`: solo afecta la recarga en caliente del modo desarrollo.
- 2 × `set-state-in-effect` en `Publico.jsx`: la preselección desde la grilla y el foco posterior. Funcionan y están cubiertos por la prueba de navegador.

## Pendientes y límites

- **Criterio 13:** no hay repositorio en GitHub ni proyecto en Lovable, y no se compartió nada con nadie. Lo decide la responsable del proyecto.
- **Lovable:** el stack lo menciona; el proyecto es Vite + React + Tailwind y no se probó dentro de Lovable.
- **Avance del día 11** del plazo: no corresponde todavía.
- La prueba de navegador usa Chrome de escritorio emulando un celular de 360 px, no un teléfono real. No se probó con lector de pantalla.
- La previsualización en Artifacts se generó desde el mismo código, pero la prueba automática corrió sobre `vite preview`, no dentro del marco de Artifacts. Allí el navegador bloquea las descargas; hay botones «Copiar».
- Demo de una sola sesión de edición: sin sincronización ni exclusión entre computadoras.
