# Prueba de viabilidad: LibreOffice WebAssembly como motor DOCX

Fecha: **13 de diciembre de 2026**. Rama `feature/docx-engine`. Estado: **viable dentro de la extensión; pendiente de decisión sobre tamaño y fidelidad de paginación**. No se modificó el motor de producción ni el paquete de la tienda.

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

## Pendiente antes de decidir

- Memoria máxima del proceso con documentos grandes (no se midió: `performance.memory` no incluye la memoria WASM).
- Comportamiento en el popup: cargar 236 MB allí es arriesgado; la conversión DOCX debería ir a la pestaña completa.
- Revisión de licencias de todos los componentes incluidos en la compilación y del texto de avisos.
- Alternativa más pequeña (compilación propia o ZetaOffice) si el tamaño no se acepta.
