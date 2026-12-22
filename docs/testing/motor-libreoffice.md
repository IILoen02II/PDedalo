# Prueba de viabilidad: LibreOffice WebAssembly como motor DOCX

Fecha: **13 de diciembre de 2026**; integración y números del índice: **16 de diciembre de 2026**. Rama `feature/docx-engine`. Estado: **integrado en la pestaña DOCX a PDF y en el lote, con el motor anterior como respaldo; probado de extremo a extremo en Chrome con ventana** (ver [Prueba en la extensión](#prueba-en-la-extensión)). El popup sigue usando el motor anterior.

## Qué se probó

- Motor: `@matbee/libreoffice-converter` 2.7.2, LibreOffice compilado con Emscripten, licencia **MPL-2.0** (gratuita; exige conservar avisos e indicar dónde está el código fuente). Se incluye en el paquete; nunca se carga desde una CDN.
- Entornos: Node 26 y Chrome sin red, con una extensión MV3 de laboratorio ([dev/engine-lab](../../dev/engine-lab/README.md)).
- Muestras: los sintéticos de `tests/fixtures/` y el documento TOGAF de [dibujos-anclados.md](dibujos-anclados.md), comparado con su exportación de Word. Los PDF generados quedan en `.build/engine-lab/`, fuera de Git.

## Resultados

| Criterio | Motor actual (docx-preview + html2canvas) | LibreOffice WASM |
| --- | --- | --- |
| Dibujos anclados, sintético 17 (Word: 160,4/18,3 · 26,7/109,9 · 100,2/97,1 pt) | Desplazados hasta ~200 pt; descarga bloqueada por `captureOverflow` | 160,4/18,4 · 26,6/109,9 · 100,2/97,1 pt |
| Dibujos anclados, TOGAF (Word: 160,4/18,3 · 26,6/131,8 · 100,1/92,7 pt) | Bloqueado en las hojas 1, 10 y 14 | 160,4/18,4 · 26,6/131,7 · 100,1/97,1 pt; ninguno fuera de la hoja |
| Páginas, sintético 17 (Word: 4) | 4 hojas con geometría distinta | 5: el texto de la última hoja pasa a una nueva |
| Páginas, TOGAF (Word: 30) | 31, con bloqueo | 28 sin ajustes (6/30 hojas empiezan igual que en Word); 29 con `js/docx-normalize.js` (20/30) |
| Secciones mixtas, sintético 16 (Word: 6, mismos tamaños) | 6 | 6, mismos tamaños y caracteres de texto |
| Texto seleccionable y buscable | No (JPEG por página) | Sí (fuentes Liberation, métricamente compatibles con Arial y Times) |
| DOCX dañado (`08-danado`) | Rechazado | Rechazado (`loadComponentFromURL returned an empty reference`) |
| Imagen mayor que la hoja (`13`) | Bloqueado | Genera el PDF con la imagen recortada: hay que conservar un aviso |
| Arranque en Chrome | — | 1,6–1,7 s |
| Conversión en Chrome | No medida en esta prueba | 0,2–1,8 s por documento; TOGAF 1,8 s |
| Red | Ninguna | Ninguna (Chrome con todos los nombres sin resolver) |
| Tamaño del motor | ~4 MB toda la extensión | 236 MB (`soffice.wasm` 141 MB + `soffice.data` 95 MB); 76 MB comprimido |

El límite de paquete de Chrome Web Store es de 2 GB; el tamaño cabe, pero cada instalación y actualización descarga unos 80 MB.

## Requisitos técnicos encontrados

1. **`unsafe-eval`.** Embind genera funciones con `new Function`. En una página normal de la extensión falla con `EvalError`, y el arranque se queda indefinidamente en «Compiling WebAssembly module…». MV3 no permite `unsafe-eval` en `extension_pages`. Se resolvió con una **página sandbox** (`"sandbox": {"pages": [...]}`), cuya CSP sí lo admite. Esa página no tiene API de Chrome; se comunica con el resto por `postMessage`. Todo el código sigue incluido en el paquete, como exige la tienda.
2. **Aislamiento de origen.** El motor usa hilos (`SharedArrayBuffer`). `cross_origin_embedder_policy: require-corp` y `cross_origin_opener_policy: same-origin` en el manifest dan `crossOriginIsolated === true` también en la página sandbox.
3. **Workers.** Desde la página sandbox no se puede crear un worker con una URL de la extensión (`SecurityError`). Un envoltorio en blob que llama a `importScripts` con la URL original funciona, incluidos los hilos internos del motor.
4. **Tiempo de espera interno.** El paquete fija 120 s para la inicialización; con la CSP correcta no hace falta cambiarlo.

## Paginación del TOGAF: causas y ajustes

Método: copias modificadas del DOCX (`dev/engine-lab/tools/variants.mjs`), convertidas en Chrome y comparadas con el PDF de Word por posición de cada línea (`lines.mjs`) y por el texto con que empieza cada hoja (`pagestarts.mjs`). Las fuentes y el interlineado no son la causa: la distancia entre líneas es idéntica (14,5 pt en el cuerpo, 15,6 pt en el índice).

| Causa | Efecto en LibreOffice | Ajuste en `js/docx-normalize.js` |
| --- | --- | --- |
| Índice exportado por Google Docs: campo `TOC` con `\t "Heading 1,1,…"` | Pierde el espaciado directo de los títulos (capítulo → «1.1»: 13,8 pt frente a 27,8 en Word) y deja los títulos vacíos con `keepNext` en la hoja anterior, de modo que el capítulo 1 empieza en la hoja 2 | Se quitan solo los marcadores de ese campo; el índice ya calculado queda como texto con sus hipervínculos |
| Altura mínima de fila (`trHeight` `atLeast` o sin `hRule`) con márgenes de celda superior e inferior | Word suma esos márgenes a la altura mínima; LibreOffice no. Cada fila del TOGAF queda ~3,5 pt más baja | Se suman los márgenes efectivos (celda, tabla, estilo) a la altura mínima |

Reproducido en `18-estilo-google-docs-sintetico.docx`: Word 4 hojas; LibreOffice sin ajustes 3; con ajustes 4, con las mismas posiciones (±1 pt; queda ~0,8 pt por fila en tablas con altura mínima). Los sintéticos 15, 16 y 17 no reciben ningún ajuste y conservan 5, 6 y 5 hojas. Variantes descartadas: renombrar los estilos de título, quitar `tcMar` o los decimales, mover el `sectPr` o los párrafos vacíos de la portada.

Lo que queda en el TOGAF (29 hojas frente a 30; 20/30 hojas empiezan igual): cortes de hoja distintos en tablas largas (hojas 7, 17 y 20) y en las hojas horizontales 23–28, que se acumulan hasta una hoja menos. Cumple 30 ± 1 hojas, pero no el otro límite fijado (90 % de las hojas empezando a ±2 líneas de Word), por lo que la integración debe avisar de que el número de páginas puede variar respecto a Word.

## Números de página del índice

Caso: documento de Word real (29 páginas, 3 secciones, numeración reiniciada en la segunda) cuyo índice se guardó sin actualizar. Word recalcula los campos `PAGEREF` al exportar a PDF; LibreOffice muestra los números guardados (2, 2, 3, 3, 5… en lugar de 3, 3, 4, 5, 6…). LibreOffice ya coloca cada título en la misma hoja que Word.

| Opción probada | Resultado |
| --- | --- |
| `.uno:UpdateAllIndexes` antes de exportar (parche del worker) | Números correctos, pero regenera el índice: aplica la numeración del estilo «TDC 1» que Word anula en cada entrada («2.2», «2.3»…) y cambia espacios. Descartado |
| Quitar los marcadores del campo TOC | Se pierden números y parte del texto del índice. Descartado |
| Dos conversiones: marcadores propios exportados como destinos del PDF, número impreso calculado por sección y relleno de los `PAGEREF` (`js/docx-pagerefs.js`) | Los 12 títulos del índice y las listas de tablas e ilustraciones con el número de Word (incluida «Bibliografía», 28; sin la corrección: 2, 2, 3, 3, 5…), el índice conserva su formato y las 29 hojas. Medido en el laboratorio; falta repetirlo en la extensión real. Igual que Word: no regenera el índice, solo los números |

Detalles: LibreOffice exporta los marcadores como destinos con nombre con la opción `ExportBookmarksToPDFDestination` (en JSON en `filterOptions`), pero no los que empiezan por «_» de forma utilizable, así que se añaden marcadores `PDedaloRefN` junto a cada destino y `PDedaloSecN` al principio de cada sección. El número impreso sigue `w:pgNumType` (inicio y formato: decimal, romanos, letras). Un `PAGEREF` con `\p` o con un formato numérico propio no se toca. Sintético: `19-indice-desfasado-sintetico.docx` (Word: ii, 1 y 2 en el índice y 2 en la referencia cruzada; igual en la prueba).

## Bloqueos

1. **Exportación a PDF con imágenes (resuelto).** El paquete reserva 4 hilos. Al exportar un documento con muchas imágenes, LibreOffice pide otro hilo mientras el hilo principal espera; el hilo nuevo nunca arranca y la conversión se cuelga (la segunda conversión del documento real, 3 de 3 veces). Con 16 hilos reservados: 9 de 9 conversiones correctas, 1,5–4,3 s. Pero el **arranque** seguía atascándose de vez en cuando (ver el punto de «Pendiente» y el siguiente apartado); con **32** hilos reservados (parche documentado en [lib/libreoffice-notices](../../lib/libreoffice-notices/README.md)): 0 atascos en 44 arranques seguidos (con 16: 1 de 14 en la misma prueba, y ≈ 1 de cada 8 en las repeticiones de lotes), a costa de 0,2 s más de arranque (2,3 s frente a 2,1 s). Cuenta de workers durante el atasco: igual que en un arranque normal (17), es decir, la reserva ya estaba creada y se quedó corta, no ausente.
2. **Arranque atascado (resuelto en la integración; la causa era la visibilidad, no la carga ni la batería).** El arranque de LibreOffice (`Initializing LibreOfficeKit...`) no termina si su marco está oculto (`display:none`, `visibility:hidden` o dentro de un contenedor así) o si la pestaña se oculta mientras arranca, y **no se recupera al volver**. Es lo que se veía antes como arranques de 15 minutos: las pruebas sin ventana y la vista previa oculta cumplían esa condición. Con el marco visible el arranque tarda 1–2 s. Con la pestaña oculta y el motor ya arrancado, la conversión sí termina.
3. **`SharedArrayBuffer` en el marco (resuelto).** La página sandbox tiene origen opaco y, aunque la página que la contiene está aislada (COOP/COEP), no hereda el aislamiento: el worker fallaba con `SharedArrayBuffer transfer requires self.crossOriginIsolated`. Hace falta `allow="cross-origin-isolated *"` en el marco (sin el `*` no basta).
4. **Vista previa con la pestaña oculta (resuelto).** pdf.js dibuja con `requestAnimationFrame`, que Chrome pausa en pestañas ocultas; con `intent: 'print'` no lo usa.

Integración resultante (`js/engine-lo.js`):

- El marco del motor se crea en la página de nivel superior (`tool.html`, `batch/batch.html`), nunca dentro del panel oculto de la vista previa. La sandbox acepta mensajes por origen, no por ventana, y responde a esa página.
- Solo se lanza con la pestaña visible; si se oculta antes de terminar el arranque, se relanza al volver (~2 s). Con la pestaña oculta de principio, espera a que se muestre.
- El arranque se intenta hasta 3 veces (límites de 20, 40 y 60 s, que solo cuentan con la pestaña visible); cada conversión tiene 120 s.
- Si se superan o el motor falla, se retira el marco y se convierte con el motor anterior, con un aviso. Tras dos fallos seguidos no se vuelve a intentar en esa pestaña.

## Prueba en la extensión

Chrome 159 en Windows 11 (i5-1135G7, 4 núcleos), ventana visible y perfil temporal, sin red. Se cargó la extensión construida (`node tools/build-extension.mjs development`) y se usó la interfaz real: elegir archivo, convertir y descargar.

| Caso | Resultado |
| --- | --- |
| Arranque del motor (pestaña visible, 32 hilos) | 2,1–2,5 s con perfil nuevo; ≈ 2,1 s con perfil persistente |
| Documento real de 29 páginas (dos conversiones por el índice), individual | 6,5 s el motor; 10–12 s de clic a descarga con arranque |
| Lote de 3 documentos (el anterior, el sintético 19 y el 01) | ≈ 12 s; ZIP con los 3 PDF |
| Sintéticos 19, 17 y 01 | 1,3 s, 0,3 s y 0,07 s con el motor ya arrancado |
| Números del índice y listas de tablas e ilustraciones frente a Word | Las 33 líneas coinciden; el sintético 19 también (ii, 1, 2 y 2) |
| Texto del PDF | Seleccionable (pdf.js lo extrae) |
| Arranque forzado a fallar (límite de 1 s) | Se usa el motor anterior y se avisa; el PDF se descarga |
| Pestaña ocultada durante el arranque o abierta en segundo plano | Se relanza al mostrarla y queda listo en 2–3 s |
| Conversión con la pestaña oculta (documento de 29 páginas) | Termina en ≈ 54 s, frente a 6,5 s visible; sin ella se colgaba |

Con los avisos de uso: fuentes sustituidas y paginación que puede diferir de Word (el motor los muestra siempre); además, relaciones externas bloqueadas cuando las hay.

## Pendiente

- **Arranque que se atasca muy de vez en cuando (≈ 1 % con 32 hilos; los reintentos lo recuperan).** Con 32 hilos: 1 atasco en 94 arranques (44 y 30 sin atascos con la pestaña libre y un perfil nuevo o persistente; 1 de 20 con la página principal ocupada 4 s). Antes: Con 16 hilos reservados, en ≈ 1 de cada 8–14 arranques con la pestaña visible LibreOffice se quedaba en `Initializing LibreOfficeKit...` (confirmado con el registro del motor) y acababa en el motor anterior a los 90 s (lotes de ≈ 134 s en lugar de ≈ 12 s); más frecuente con el equipo cargado o en batería. Con 32: 0 de 44. El arranque se reintenta además a los 20 s con un marco nuevo.
- Memoria máxima del proceso con documentos grandes (no se midió: `performance.memory` no incluye la memoria WASM).
- Popup: sigue con el motor anterior (`preview.html?motor=basico`); cargar 236 MB y ~1 GB de memoria allí es arriesgado. Falta decidir si su botón Convertir pasa la conversión a la pestaña.
- Alternativa más pequeña (compilación propia o ZetaOffice) si el tamaño no se acepta.
