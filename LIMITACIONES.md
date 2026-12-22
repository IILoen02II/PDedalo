# Límites y problemas conocidos

## Fidelidad y paginación

- La pestaña DOCX a PDF y la de lotes convierten con LibreOffice 24.8 (WebAssembly). Su paginación es mucho más cercana a Word, pero no idéntica: tablas largas y muchas secciones pueden cambiar saltos y número de páginas. Las imágenes mayores que la hoja se recortan. El arranque se reintenta hasta 3 veces (20, 40 y 60 s) y cada conversión tiene un máximo de 120 s; si se superan o el motor falla, se usa el motor básico descrito abajo, con un aviso. Con el equipo muy cargado el arranque puede no completarse ([prueba](docs/testing/motor-libreoffice.md#bloqueos)). Usa ~240 MB de disco y del orden de 1 GB de memoria mientras la pestaña está abierta.
- Los números de página del índice y de las referencias `PAGEREF` se recalculan con una primera conversión. No se recalculan los `PAGEREF` con `\p` o con formato numérico propio, ni los campos de páginas fuera del cuerpo del documento.
- Motor básico (popup y respaldo): docx-preview representa OOXML mediante HTML/CSS; no implementa el motor de Word. Saltos manuales y cambios de sección no equivalen a repaginación automática según líneas, tablas o campos. `ignoreLastRenderedPageBreak: true` evita tratar marcas antiguas de Word como una garantía de páginas actuales.
- Ante desbordamiento vertical, PDedalo intenta separar párrafos, tablas y otros bloques completos. Las tablas grandes con cuadrícula compatible se separan entre filas, manteniendo juntas las celdas que abarcan varias filas. Con encabezados o pies se obtienen variantes de continuación por sección, conservando su tamaño, márgenes y encabezados/pies cuando se puede identificar la maqueta sin ambigüedad. Incluye cambios vertical → horizontal → vertical. Si dos secciones tienen maquetas iniciales indistinguibles pero continuaciones distintas, no se repagina esa hoja. Los documentos ya paginados con encabezados o pies alternos requieren recalcular la paridad antes de insertar páginas. Las filas, imágenes o párrafos indivisibles que superan la hoja, las secciones complejas y el desbordamiento horizontal pueden impedir la exportación. La detección también comprueba scroll, rectángulos descendientes y solapamiento con el pie. Sigue siendo heurística. Consulta la [comparación de secciones mixtas con Word](docs/testing/secciones-mixtas.md).
- `overflow: visible` permite ver el desbordamiento del contenedor. La descarga por imágenes se detiene si detecta un posible recorte. Todavía puede haber recortes no detectados. La impresión puede redistribuir el contenido y producir páginas adicionales con márgenes distintos de los del original.
- El PDF automático es JPEG por página (escala 2, calidad 0.92), sin texto seleccionable, estructura accesible, enlaces ni búsqueda. Puede perder nitidez y crecer mucho. html2canvas reproduce un subconjunto de HTML/CSS; ecuaciones, VML, sombras, rotaciones y efectos pueden diferir de la vista HTML.
- La impresión puede conservar texto seleccionable, pero no corrige el HTML. Las páginas CSS con nombre respetaron tamaños mixtos en Chrome sin ventana; el diálogo, sus opciones y el destino pueden modificarlos. Consulta [las pruebas de fase 3](docs/testing/history/PRUEBAS_FASE_3.md).
- Las fuentes incrustadas están desactivadas. No se determina de forma fiable si una familia solicitada está instalada; las sustituciones cambian medidas y saltos. Se advierte siempre. No se garantiza soporte de Strict OOXML, firmas, macros, objetos OLE, ActiveX, SVG/EMF/WMF del documento ni HTML incrustado. Se exige el documento principal Word sin macros en `word/document.xml`, con namespace transitional y XML UTF-8.
- Los cuadros de texto VML con texto Word se convierten a texto lineal en su ubicación en el flujo. Su marco, posicionamiento y formato interno pueden cambiar. No se garantiza exactitud de encabezados, pies, numeración de páginas/campos, índices, revisiones, notas, tablas partidas ni listas. Los comentarios y la representación de cambios están desactivados. Compara con Word/LibreOffice.

## Seguridad y consumo de recursos

| Límite inicial | Valor | Momento de control |
|---|---:|---|
| Archivo de entrada | 20 MiB | Antes de leer y antes de procesar |
| Partes ZIP | 2 000 | Directorio central |
| Tamaño descomprimido total | 64 MiB | Declarado y bytes reales del flujo |
| Parte individual / XML | 16 MiB / 8 MiB | Metadatos y flujo; XML antes del parser |
| Páginas del motor | 150 | Después de representar |
| Lado de canvas / imagen | 8 192 px | Antes de capturar / después de decodificar imagen |
| Píxeles por captura / imagen | 24 millones | Antes de capturar / después de decodificar imagen |
| Píxeles acumulados de captura | 500 millones | Antes de comenzar el PDF |
| Recursos de representación | 15 s | Espera de imágenes y fuentes |

Se configura en `js/config.js`. Los límites de píxeles de captura se aplican después de multiplicar por la escala. El límite acumulado puede permitir 50 páginas A4 simples y rechazar 150; es intencional. La interfaz no promete porcentaje durante renderAsync.

Las comprobaciones de ZIP, CRC y XML reducen riesgos; **no garantizan seguridad frente a documentos hostiles**. JSZip puede asignar memoria y hacer trabajo síncrono antes de emitir un chunk. `pause()` no es cancelación dura. DOMParser, la decodificación de imágenes y docx-preview pueden consumir CPU/memoria antes de que nuestros controles posteriores actúen. No hay trabajador aislado, presupuesto de memoria garantizado, watchdog. La vista individual y el popup no tienen botón de cancelación; la pestaña de lotes permite cancelar, pero espera a que termine el paso en curso. Una pestaña puede bloquearse y exigir cerrarla. Usa documentos de confianza en esta fase.

Se rechazan ZIP64, ZIP multipartes, rutas ambiguas, nombres duplicados, métodos distintos de STORE/DEFLATE, XML con DTD/entidades y otras variantes no admitidas. No se comprueba la semántica completa del estándar OOXML. Un OLE antiguo `.doc` y un Office cifrado pueden compartir contenedor: el error contempla tanto cifrado como daño o formato no compatible, sin inventar identificación. Un flag explícito de cifrado ZIP sí permite un mensaje específico. La protección de edición de Word no equivale a cifrado y no se diagnostica como contraseña.

Las relaciones externas se eliminan, así como referencias directas `src`/`href` en XML y elementos activos conocidos. Recursos locales no admitidos se omiten; faltará contenido. CSP bloquea conexiones, importaciones externas de estilos, imágenes remotas, fuentes remotas y objetos. Los estilos del documento pueden seguir afectar su propio marco. No hay afirmación de cero solicitudes observadas hasta completar la prueba Network de la matriz.

El derivado de JSZip retira la compilación de callbacks de texto. V8 con generación dinámica prohibida permitió cargar las distribuciones y usar ZIP/PDF en pruebas; eso no equivale a haber cargado la extensión en Chrome.

## Dividir, PDF a imágenes, marca de agua, superposición y firma visual

- Se admiten PDF de hasta 50 MB y 200 páginas. Los PDF con contraseña no se abren; el resultado no puede superar 100 MiB.
- **PDF a imágenes** comprueba los límites antes de empezar (8 192 px por lado, 24 millones de píxeles por página, 500 millones en total) y nombra la página que no cabe. Si el PDF contiene imágenes escaneadas en JPEG 2000, JBIG2 o fax, o de más de 24 megapíxeles, **no se convierte**: PDF.js las omitiría sin avisar.
- **Dividir, Organizar, Extraer y Numerar** eliminan del archivo guardado las páginas excluidas aunque un enlace o un campo de formulario llegue a ellas, para que no quede texto ni datos ocultos. Los enlaces internos de una página a otra no funcionan en la copia (los enlaces web sí). Los formularios se copian con su aspecto, pero dejan de ser rellenables.
- **Marca de agua**: el texto admite letras latinas, números y signos habituales (sin emojis ni otros alfabetos). Es un dibujo sobre la página: cualquiera puede quitarla con otra herramienta.
- **Superposición**: el segundo PDF se ajusta sin deformarse y centrado; las anotaciones y formularios del segundo PDF no se copian. «Debajo» no se ve si la página original tiene un fondo opaco.
- **Firma visual** solo coloca una imagen, en una página por guardado. **No es una firma digital** ni acredita identidad. Modificar un PDF ya firmado digitalmente invalida su firma.
- Una página muy compleja puede bloquear la pestaña unos segundos; Cancelar actúa entre páginas.

## Memoria, descargas y diagnósticos

Los documentos no se guardan en localStorage, IndexedDB, caches ni Chrome storage. La extensión usa `chrome.storage.local` para la preferencia de tema y, al actualizar, para retirar el registro de activación de versiones anteriores. Se conservan referencias transitorias al File, DOM y datos necesarios mientras la pestaña está abierta. El saneamiento genera un segundo paquete en memoria, aumentando el pico de RAM. Se eliminan DOM y estilos al cambiar de archivo o fallar; el recolector decide cuándo recupera memoria. No hay borrado criptográfico de RAM.

Las imágenes usan data URLs para evitar URLs internas sin API pública de liberación. Los canvas se ponen a tamaño cero después de cada página; el PDF conserva sus imágenes comprimidas hasta finalizar. La URL Blob de descarga se revoca después de 60 segundos, al seleccionar otro documento o al cerrar la pestaña. El navegador/usuario administra el PDF descargado y sus posibles archivos temporales.

El popup convierte en un marco local dimensionado para papel y conserva la selección y el resultado en memoria. Si Chrome cierra el popup antes de descargar, la conversión se interrumpe y es preciso volver a seleccionar los archivos. La pestaña completa se abre desde su enlace y permite mantener la herramienta abierta mientras se trabaja.

Las advertencias de consola de terceros se silencian dentro del marco para evitar registrar identificadores del documento. Los errores propios se traducen a mensajes de interfaz sin volcar stacks o contenido. Un fallo puede resultar menos específico que el mensaje original de la biblioteca. No se ha auditado exhaustivamente cada rama de las bibliotecas.

## Decisión de continuidad

La fase 1 se cerró con las comprobaciones reportadas por el usuario en Chrome y las pruebas automáticas. La cobertura se limita a los casos de la matriz y no garantiza compatibilidad con todos los documentos. Consulta [las pruebas de fase 1](docs/testing/history/PRUEBAS_FASE_1.md).
