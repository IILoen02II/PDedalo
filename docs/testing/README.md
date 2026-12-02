# Pruebas de PDedalo

Este índice separa los procedimientos vigentes de los registros históricos. Cada informe conserva la fecha, la versión y el alcance de sus pruebas.

## Guías vigentes

- [Dibujos anclados: diagnóstico y alternativas](dibujos-anclados.md): reproducción sintética del fallo de TOGAF y estimaciones antes de una modificación amplia del motor.

- [Secciones mixtas y comparación con Word](secciones-mixtas.md): regresión vertical → horizontal → vertical, corrección local y diferencias de fidelidad pendientes.

- [Guía de la beta](../../tools/beta-guide.md): instalación, actualización y desinstalación en Chrome.
- [Lista manual de la beta](../../tools/beta-checklist.md): seis herramientas, navegación, temas y límites.
- [Herramientas PDF: procedimiento manual](pdf-tools.md): archivos existentes y resultados esperados al organizar, extraer, numerar, unir y convertir imágenes.
- [Limitaciones conocidas](../../LIMITACIONES.md): alcance del motor, paginación, fuentes y recursos.
- [Revisión previa a hacer público el repositorio](publication-review.md): alcance, hallazgos y decisiones pendientes. El repositorio sigue privado.

Las guías de la beta permanecen en `tools/` porque [el empaquetador](../../tools/build-beta.mjs) las incluye como `GUIA.md` y `PRUEBAS.md`. No son informes de resultados.

## Comandos del proyecto

Ejecutar desde la raíz del repositorio, con Node.js.

```powershell
node --test
node tools/verify.mjs
```

`npm test` es el alias de `node --test` en [package.json](../../package.json). Las [pruebas automáticas](../../tests/) cubren validación, límites, cola, cancelación, JSZip, migración del almacenamiento, operaciones de páginas y estados de interfaz. `verify.mjs` comprueba hashes, avisos de terceros, sintaxis y rutas locales.

Con Chrome instalado en `C:/Program Files/Google/Chrome/Application/chrome.exe`:

```powershell
node tools/check-popup.mjs
node tools/check-pagination.mjs
node tools/check-pagination.mjs --ui
node tools/check-pagination.mjs --batch
```

El recorrido de popup abre Chrome en un perfil temporal y usa DevTools para disparar el icono y simular eventos de selección. Prueba las seis herramientas sin conexión, incluida la descarga de lotes y la reapertura de los PDF. Las variantes `--ui` y `--batch` de paginación prueban la interfaz individual y la cola de lotes en Chrome sin ventana. El comando sin opciones comprueba paginación y salidas de impresión. La lista manual cubre el selector, el arrastre y el diálogo nativo de impresión.

Para enfocar un recorrido de Chrome, usa **solo una** variable de filtro por ejecución de `check-popup.mjs`: `PDEDALO_NAVIGATION_ONLY=1`, `PDEDALO_PDF_ONLY=1`, `PDEDALO_COMPOSE_ONLY=1`, `PDEDALO_BRANDING_ONLY=1` o `PDEDALO_POPUP_SIZING_ONLY=1`. Esta última comprueba la altura adaptable, el regreso al menú y ambas conversiones dentro del popup. Los módulos `check-navigation.mjs`, `check-compose.mjs` y `check-branding.mjs` son auxiliares importados por ese script, no comandos independientes.

Para comprobar un ZIP beta ya generado:

```powershell
$env:PDEDALO_BETA_ZIP = 'C:\ruta\PDedalo Beta 0.2.1.zip'
node tools/check-popup.mjs
Remove-Item Env:PDEDALO_BETA_ZIP
```

Este modo comprueba el CRC y el contenido del ZIP, extrae la extensión y ejecuta el recorrido en Chrome. Para probar el ZIP de la tienda, ejecuta `node tools/build-web-store.mjs` y pasa la ruta de `Extraido` en `PDEDALO_STORE_DIR`. Para probar la actualización, añade `PDEDALO_UPGRADE_FROM` con la ruta de una carpeta descomprimida de la versión 0.2.0. El verificador instala una copia temporal, siembra un registro sintético y recarga en la misma ruta con la versión candidata.

Los datos de prueba están en [tests/fixtures/](../../tests/fixtures/). Son sintéticos. No deben sustituirse por documentos personales versionados. `node tools/create-fixtures.cjs` regenera muestras: no es necesario para ejecutar las pruebas y modifica archivos, por lo que no forma parte de esta reorganización.

## Resultados ya documentados e historial

El [registro de beta 0.2.0](history/PRUEBAS_BETA_0_2.md) documenta los resultados y pendientes de esa versión. Las confirmaciones manuales del usuario corresponden a sus casos originales.

| Registro | Alcance histórico |
| --- | --- |
| [Fase 0](history/PRUEBAS_FASE_0.md) | Viabilidad inicial y matriz DOCX; pendientes originales |
| [Fase 1](history/PRUEBAS_FASE_1.md) | Consolidación, parche JSZip y cierre manual |
| [Fase 2](history/PRUEBAS_FASE_2.md) | Conversión individual y confirmación del usuario |
| [Fase 3](history/PRUEBAS_FASE_3.md) | Paginación e impresión |
| [Fase 4](history/PRUEBAS_FASE_4.md) | Lote, límites, cola y cancelación |
| [Fase 5](history/PRUEBAS_FASE_5.md) | Modelo de acceso de la versión anterior |
| [Fase 6](history/PRUEBAS_FASE_6.md) | Interfaz, accesibilidad, popup y navegación de la versión anterior |
| [Editor y herramientas PDF](history/PRUEBAS_EDITOR_PDF.md) | Incorporación de herramientas, exportaciones y navegación persistente |
| [Beta 0.2.0](history/PRUEBAS_BETA_0_2.md) | Verificación del último paquete previsto para amigos |
| [Popup compacto e Imágenes a PDF](popup-compacto.md) | Tamaño, transferencia y conversiones probadas en noviembre de 2026 |

Los comandos y las rutas en código de los registros históricos se interpretan desde la raíz del repositorio, salvo indicación expresa. Las muestras generadas temporalmente en revisiones pasadas no se añaden al repositorio al archivar el informe. Para los nombres de ejemplos actuales, usa las guías vigentes.
