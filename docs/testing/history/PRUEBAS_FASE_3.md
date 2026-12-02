# Fase 3: paginación y fidelidad

**Fase 3 completada.** El usuario confirmó que pasaron los casos manuales pendientes de impresión en Chrome con la extensión instalada. La confirmación se registra como evidencia reportada por el usuario; no es una repetición independiente ni aporta un recuento de referencia de Word o LibreOffice. Se mantienen las limitaciones de paginación y márgenes.

## Pruebas automáticas

- `node --test`: 15 aprobadas, 0 fallidas.
- `node tools/verify.mjs`: hashes, licencias, sintaxis, referencias locales y búsqueda de llamadas directas a código dinámico verificados.
- `node tools/check-pagination.mjs`: ejecuta el motor real en Chrome sin ventana y comprueba el número de secciones, la generación del PDF por imágenes y el rechazo del documento largo. Sirve la vista previa con la CSP del proyecto en un servidor temporal de bucle local e inyecta los DOCX sintéticos en memoria. La extensión no necesita ese servidor. Los PDF quedan en la carpeta temporal indicada por el script.

## Resultados observados en Chrome sin ventana

Se compararon estructura, dimensiones y marcadores con los DOCX sintéticos definidos en `tools/create-fixtures.cjs`. Se midieron las hojas con Poppler y se inspeccionaron páginas renderizadas, texto y recursos del PDF. El DOCX proporciona una referencia para los saltos explícitos y los tamaños, pero no establece dónde paginaría Word el texto continuo.

| DOCX sintético | Descarga por imágenes | Impresión del marco |
|---|---|---|
| `02-tabla-imagen-lista` | 1 hoja; se ven celdas, imagen, lista, encabezado y pie. | 1 hoja; mismos elementos visibles; texto extraíble, incluido el encabezado, el pie y la tabla. |
| `03-saltos` | 3 hojas A4 con los marcadores 1, 2 y 3 en orden. | 3 hojas A4 con un marcador extraíble por hoja. |
| `04-largo-sin-saltos` | Una sección de unos 4471 px para una hoja de 1123 px. La vista previa conserva el párrafo final. El aviso y el rechazo impiden descargar una captura incompleta. | 4 hojas; se extrajeron los 240 párrafos. Las hojas 2, 3 y 4 empiezan en los párrafos 59, 121 y 183 y tienen poco margen vertical. |
| `06-a4`, `06-carta`, `06-horizontal` | 1 hoja por archivo: A4 vertical, Carta vertical y A4 horizontal. | Mismos tamaños y orientación nominales, con una diferencia inferior a 1 pt en el lado corto de A4. |
| `06-mixto` | 2 hojas: A4 vertical y Carta horizontal. | 2 hojas en el mismo orden y con ambos rótulos extraíbles. |
| `07-fuente-ausente` | 1 hoja con texto visible y fuente de reemplazo. | 1 hoja; Chrome usó Times New Roman en este equipo y se extrajo «áéíóú ñÑ». |

El PDF por imágenes no dio texto extraíble. El marco impreso no contiene los controles de la herramienta, por lo que esta prueba no verifica su exclusión al usar el botón de la extensión instalada. Antes del ajuste de CSS, Chrome imprimía una hoja Carta vacía inicial en los ocho casos; tras el ajuste desapareció en todos.

## Matriz manual con la extensión instalada

Recarga PDedalo en `chrome://extensions` y abre la herramienta. Los archivos están en `tests/fixtures/` y terminan en `-sintetico.docx`. Abre el mismo DOCX en Word o LibreOffice para comparar páginas, cortes y contenido.

| Archivo | Acción | Resultado esperado |
|---|---|---|
| `02-tabla-imagen-lista` | Descarga e imprime con **Guardar mediante impresión** → **Guardar como PDF**. | Una hoja sin controles ni hoja vacía; tabla, imagen, lista, encabezado y pie visibles. Se puede seleccionar el texto del PDF impreso. |
| `03-saltos` | Compara ambas salidas con el DOCX. | Tres hojas sin blancos adicionales, con los marcadores 1, 2 y 3 en orden. |
| `04-largo-sin-saltos` | Intenta descargar; luego imprime y compara los cortes. | Aviso y ninguna descarga por imágenes. En impresión aparecen los párrafos 1 a 240; anota cuántas hojas salen y si alguna línea queda cortada. |
| `06-a4`, `06-carta`, `06-horizontal`, `06-mixto` | Revisa las dimensiones de ambas salidas. | A4 vertical, Carta vertical y A4 horizontal; en el mixto, A4 vertical seguido de Carta horizontal. Si el diálogo uniforma el papel, anota el destino y los ajustes. |
| `07-fuente-ausente` | Compara ambas salidas y selecciona la frase en el PDF impreso. | Se conservan tildes y ñ; la fuente puede variar por equipo. |
