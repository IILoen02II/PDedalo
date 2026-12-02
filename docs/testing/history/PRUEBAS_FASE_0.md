# Pruebas de fase 0

Registro inicial: **7 de noviembre de 2026**, asistencia de IA. No se recibió ningún documento real del usuario. Los documentos de `tests/fixtures/` son sintéticos; su existencia no significa que hayan pasado pruebas visuales. No se ha aprobado la fidelidad del motor.

## Verificado mediante ejecución

Comandos desde la raíz, con Node.js:

```powershell
node --test tests/core.test.mjs
node tools/verify.mjs
node tools/create-fixtures.cjs
```

| Comprobación | Resultado y alcance |
|---|---|
| Selección por extensión, tamaño, nombre con tildes/ñ y MIME vacío | Ejecutada en Node; valida el objeto de archivo simulado, no el selector de Chrome |
| ZIP sintético DOCX, lectura secuencial y CRC de partes | Ejecutada con JSZip real |
| Texto arbitrario, firma OLE sintética, ZIP truncado y ZIP genérico | Rechazados por validación del contenedor; OLE sintético no es un .doc real ni un Office cifrado |
| Flag de cifrado en ZIP sintético | Rechazado con diagnóstico específico; no sustituye la prueba de Word con contraseña |
| Tamaño declarado excesivo y discrepancia entre cabeceras | Rechazados antes de descompresión |
| Payload ZIP alterado | CRC real detecta la alteración |
| Bytes reales superiores al presupuesto declarado | El flujo se detiene con error de límite |
| Límites individuales y acumulados de captura | Verificados con dimensiones numéricas; no se crearon canvas |
| JSZip original y adaptador de setImmediate | Carga y DEFLATE ejecutados en contexto V8 que prohíbe generación dinámica de código; callbacks de texto rechazados |
| Carga de cuatro UMD | Ejecutada sin generación dinámica, con DOM mínimo simulado (solo ancla); no demuestra representación HTML |
| jsPDF constructor/addPage/output | Ejecutado: PDF Blob con dos páginas vacías, A4 vertical y Carta horizontal, dimensiones comprobadas. No es un PDF de conversión ni verifica addImage/capturas |
| Manifest MV3 sin permisos/hosts, CSP restrictiva | Comprobado por prueba automatizada sobre JSON; instalación real pendiente |
| Hashes, licencias, sintaxis de módulos propios, referencias locales y ausencia de scripts inline en HTML | Verificados por `tools/verify.mjs`; no es una auditoría de seguridad |
| Fixtures sintéticos | Generador ejecutado; archivos disponibles para selección manual. No se generó un documento cifrado real |

Resultado de la suite: **13 pruebas pasaron, 0 fallaron, 0 omitidas**. Los fallos de preparación del DOM simulado se corrigieron en el entorno de pruebas antes de la ejecución final. No se interpretan estos resultados como validación visual o ejecución MV3.

Se detectó una ventana de Google Chrome en el inventario de aplicaciones. El acceso mediante la herramienta de control devolvió `window is minimized; call activate_window, refresh with get_window, then retry get_window_state`. No se cargó la extensión ni se abrió un documento en Chrome. No se midieron tiempos de conversión reales, tamaños de PDF convertidos, consumo de memoria ni solicitudes de red. La versión de Chrome usada para una conversión sigue pendiente.

## Prueba manual reportada por el usuario

**9 de noviembre de 2026.** El usuario informó que probó la extensión de fase 0 en Chrome, que las funciones que revisó funcionaron correctamente y que los PDF se veían bien. No indicó archivos, páginas, tiempos, capturas ni resultados por caso. La matriz conserva como pendientes los casos sin evidencia específica, incluida la revisión de tráfico. Este reporte no corresponde a la compilación de fase 1.

## Revisado mediante inspección del código

- Separación popup/herramienta/motor, textos centralizados y límites configurables.
- APIs y distribuciones originales, orden de carga de JSZip y docx-preview, y API de h en 0.4.1.
- Saneamiento XML, relaciones externas, HTML incrustado, recursos no rasterizados, fuentes incrustadas desactivadas y navegación anulada.
- Espera de imágenes/fuentes; detección de páginas de la librería y heurística de desbordamientos.
- Captura nominal secuencial a escala 2, JPEG 0.92, dimensiones y orientación por página; Blob y enlaces locales.
- Liberación de canvas, referencias de vista y URL Blob; exclusión de acciones simultáneas y recuperación tras errores.
- Impresión del marco del documento, CSS con tamaños de papel y finalización mediante `afterprint`.

Estas rutas requieren ejecución real en navegador, especialmente DOMParser, createImageBitmap, renderAsync, html2canvas, impresión y las defensas de recursos externos.

## Matriz de prueba manual

**P** significa pendiente. En cada caso visual, registra por separado **V** (vista HTML), **R** (PDF rasterizado) e **I** (PDF de impresión). No marques un caso como aprobado solo porque descargó un archivo.

| # | Caso y muestra disponible | Contenido V/R/I | Paginación y recortes V/R/I | Tablas/imágenes V/R/I | Encabezado/pie V/R/I | Tiempo representación / PDF | Tamaño PDF R / I | Resultado |
|---|---|---|---|---|---|---|---|---|
| 1 | Una página, tildes y ñ: `01-simple-sintetico.docx` | P | P | N/A | N/A | P | P | Pendiente |
| 2 | Tablas, imagen PNG sintética, lista, encabezado y pie: `02-tabla-imagen-lista-sintetico.docx`; añadir imágenes y tablas reales | P | P | P | P | P | P | Pendiente |
| 3 | Tres páginas por saltos explícitos: `03-saltos-sintetico.docx` | P | P | N/A | N/A | P | P | Pendiente |
| 4 | Largo sin saltos: `04-largo-sin-saltos-sintetico.docx`; observar aviso de exceso de altura | P | P | N/A | N/A | P | P | Pendiente; puede fallar el límite de captura o recortar |
| 5 | 50 páginas con saltos: `05-cincuenta-paginas-sintetico.docx`; repetir con un original real de 50+ | P | P | N/A | N/A | P | P | Pendiente |
| 6 | A4, Carta, horizontal y mixto: `06-*.docx` | P | P | N/A | N/A | P | P | Pendiente; verificar propiedades de cada página PDF |
| 7 | Fuente ausente: `07-fuente-ausente-sintetico.docx`; añadir documento real con una fuente no instalada | P | P | N/A | N/A | P | P | Pendiente; sustitución esperada, no equivalencia visual |
| 8 | `08-danado-sintetico.docx`, `08-contenedor-ole-sintetico.docx`; falta un .doc real renombrado a .docx | N/A | N/A | N/A | N/A | P | N/A | Núcleo de rechazo ejecutado; interfaz y .doc real pendientes |
| 9 | Word con contraseña de apertura (cifrado): crear copia propia y cifrarla; no incluido | N/A | N/A | N/A | N/A | P | N/A | Pendiente; no confundir con restricción de edición |
| 10 | `10-Informe con espacios tildes y ñ-sintetico.docx` | P | P | N/A | N/A | P | P | Nombre lógico validado en Node; descarga de Chrome pendiente |
| 11 | `11-recurso-externo-sintetico.docx`; contiene imagen y enlace example.com, deben omitirse sin solicitudes | P | P | P | N/A | P | P | Pendiente en navegador y Network |
| 12 | Repetir 1, 2 y 11 sin conexión | P | P | P | P | P | P | Pendiente; no se desconectó la red del usuario |

Adicionales: `extra-html-incrustado-sintetico.docx` debe mostrar solo su párrafo normal y advertir omisiones; `extra-vacio-sintetico.docx` debe producir un error claro. Tras cada archivo inválido, selecciona uno válido y comprueba que se puede reintentar. Durante una conversión, el selector y las acciones incompatibles deben estar bloqueados.

## Procedimiento exacto

1. Carga la extensión siguiendo README. Registra versión de Chrome, SO, CPU/RAM aproximadas y fuentes instaladas relevantes. Abre el original en Word/LibreOffice. Conserva una exportación de referencia si dispones de ella.
2. Abre DevTools de la pestaña de la herramienta. En **Network**, limpia el registro y deja visibles todos los tipos de solicitud. En el marco `preview.html`, comprueba también errores de CSP. Los avisos normales de las bibliotecas están silenciados por privacidad; los errores propios se muestran en la interfaz.
3. Selecciona el caso y pulsa representar. Comprueba primera/última frase, tildes/ñ, listas, orden de contenido, notas, títulos, tablas completas y cantidades de imágenes. Anota el tiempo que muestra la herramienta y las advertencias.
4. Recorre todas las páginas de la vista previa. Compara con el original, en especial fondos, posiciones, alturas de tabla, contenido entre páginas y encabezados/pies. El número de páginas del motor no es un resultado de fidelidad.
5. Descarga el PDF automático. Ábrelo, registra tamaño y tiempo de generación, y revisa todas las páginas. Intenta seleccionar texto: no debe ser seleccionable. Comprueba dimensiones/orientación de cada hoja con las propiedades del visor PDF.
6. Usa **Guardar mediante impresión**. Elige Guardar como PDF, escala inicial 100 %, márgenes Ninguno y desactiva encabezados/pies del navegador. Comprueba tamaños mixtos y vista previa. Guarda, registra el tamaño desde el archivo y prueba selección/búsqueda de texto. El estado de la herramienta no puede saber si guardaste o cancelaste.
7. Registra diferencias concretas entre original/V/R/I y capturas si procede, con número de página. Si falta contenido, marca fallo aunque el archivo se haya descargado.
8. En caso 11, no pulses enlaces externos. **No debe haber solicitudes HTTP(S)** durante lectura, representación, captura e impresión. Distingue recursos locales `chrome-extension://`, `data:` o `blob:` de conexiones externas y de solicitudes bloqueadas por CSP. Comprueba que no apareció un documento activo/iframe de HTML incrustado.
9. En Network, activa **Offline** en la pestaña y el marco de vista previa si el DevTools lo ofrece para ese contexto. Repite los casos indicados y ambas salidas. Si no puedes confirmar que afecta al marco y a impresión, desconecta temporalmente la red tú mismo y repite. Restaura la conexión al terminar. Un éxito offline demuestra disponibilidad local; no sustituye observar Network conectado.
10. Selecciona otro archivo tras cada error y vuelve a representar. Repite dos o tres conversiones consecutivas del caso 50 páginas observando el administrador de tareas de Chrome; registra bloqueos y tendencia de memoria. No se promete un valor máximo de RAM.

## Criterio de salida de fase

Al cierre inicial, faltaba evidencia manual para avanzar. El reporte posterior del usuario permite consolidar la base en fase 1, sin garantizar compatibilidad general. Los casos de la matriz sin evidencia específica siguen pendientes. El seguimiento de la nueva versión está en [PRUEBAS_FASE_1.md](PRUEBAS_FASE_1.md).
