# Secciones verticales y horizontales

Revisión del **23 de noviembre de 2026**, asistida por IA. Chrome 157.0.8103.79 en Windows y Microsoft Word local. No se publicó ni se hizo commit. Los cambios recientes del popup se conservaron.

## Causa reproducida y corrección

La representación inicial de docx-preview conservaba los tamaños y márgenes de las tres secciones sintéticas. El fallo estaba en `js/pagination.js`: `continuationTemplates` rechazaba documentos con más de un `sectPr`. Cuando había encabezados o pies, no podía generar las continuaciones necesarias, dejaba las tres hojas desbordadas y la descarga se detenía con `captureOverflow`.

Ahora se prepara un catálogo de maquetas por sección. Cada hoja se identifica por el estilo del papel, el estilo del cuerpo y los encabezados/pies. Solo se usan continuaciones compatibles; si la identificación es ambigua y las continuaciones difieren, se mantiene el bloqueo. Se conserva la cautela con encabezados pares/impares diferentes. No se cambió la biblioteca, la CSP, los permisos ni la generación PDF para forzar una orientación común.

El PDF por imágenes ya asigna formato y orientación **por página**. La impresión ya utiliza nombres de página CSS para sus tamaños. La corrección permite que esas salidas reciban las hojas de continuación adecuadas; no desactiva la protección contra recortes.

## Regresión sintética

Archivo: [16-secciones-vertical-horizontal-vertical-sintetico.docx](../../tests/fixtures/16-secciones-vertical-horizontal-vertical-sintetico.docx). Es sintético, generado por [create-fixtures.cjs](../../tools/create-fixtures.cjs), sin contenido del usuario. Tres secciones con texto numerado, una tabla, una imagen y encabezados/pies propios por sección. El contenido fuerza dos páginas por sección.

| Páginas | Sección y papel | Tamaño nominal en pt | Márgenes superior, derecho, inferior, izquierdo en pt |
| --- | --- | --- | --- |
| 1–2 | S1, A4 vertical | 595,30 × 841,90 | 36; 63; 54; 45 |
| 3–4 | S2, Carta horizontal | 792 × 612 | 50,4; 79,2; 43,2; 64,8 |
| 5–6 | S3, Carta vertical | 612 × 792 | 72; 54; 54; 36 |

**Antes:** tres hojas desbordadas; PDF automático bloqueado. **Después:** seis hojas, con tamaño y márgenes correctos para cada sección, sin desbordamientos detectados. En cada grupo se conservaron los veinte párrafos, en orden, una tabla y una imagen. Todas las hojas conservaron el encabezado y el pie de su sección, también las añadidas.

## Comparación ejecutada con Word

Se abrió el sintético en Word oculto y de solo lectura, se repaginó y se exportó una referencia PDF sin guardar cambios en el DOCX. Word produjo seis páginas. Se revisaron las propiedades de cada sección y los tamaños de **cada página** de las tres salidas: Word, PDedalo rasterizado e impresión por Chrome sin ventana.

Se renderizaron los tres PDF con Poppler y se inspeccionaron visualmente las seis comparaciones, página a página. El PDF rasterizado conserva texto como imagen; la salida de impresión permite extraerlo. Los pies de las seis capturas también se verificaron mediante píxeles del canvas antes de crear el PDF.

Los tamaños coinciden dentro de 0,6 pt de tolerancia (incluye redondeo de Chrome al imprimir). **Esto no implica una reproducción idéntica:**

| Página | Marcadores en Word | Marcadores en PDedalo |
| --- | --- | --- |
| 1 | S1-01 a S1-16 | S1-01 a S1-17 |
| 2 | S1-17 a S1-20 | S1-18 a S1-20 |
| 3 | S2-01 a S2-11 | S2-01 a S2-11 |
| 4 | S2-12 a S2-20 | S2-12 a S2-20 |
| 5 | S3-01 a S3-14 | S3-01 a S3-15 |
| 6 | S3-15 a S3-20 | S3-16 a S3-20 |

En PDedalo, impresión y rasterización conservaron la misma distribución de estos marcadores. Se observaron diferencias de tipografía, espaciado y anchura/bordes de la tabla respecto de Word. No se corrigieron aquí porque son limitaciones de representación, separadas de la selección incorrecta de maquetas de sección.

## Archivo real INFORME

Este fue el primer archivo indicado. El usuario aclaró después que el caso afectado era el documento TOGAF de la sección siguiente; los resultados de INFORME no se usan para dar por resuelto ese caso.

El archivo exacto `INFORME.docx`, en la carpeta indicada por el usuario, **contiene una sola sección A4 vertical**, aproximadamente 595,45 × 841,70 pt, con márgenes de 72 pt. Se confirmó tanto en XML como en Word. No hay una sección horizontal que permita atribuirle el fallo mixto anterior.

Word exportó seis páginas; PDedalo exportó cinco, todas verticales y con el tamaño conservado, tanto con un viewport de 360 como de 900 px. La comparación del cuerpo y las filas antes/después de la repaginación de HTML fue idéntica y no se detectaron desbordamientos. Se inspeccionaron las seis páginas de Word y las cinco de PDedalo. Hay diferencias visibles en saltos, espaciado, tabla de portada y numeración de campos; ambas salidas incluyen una hoja final sin cuerpo. El título del índice aparece al final de la portada en PDedalo. Por tanto, **no se da por aprobada la fidelidad de INFORME ni se afirma que sus cinco páginas sean equivalentes a las seis de Word**.

El original se abrió en solo lectura y se cerró sin guardar. Sus PDF y PNG de diagnóstico se guardaron exclusivamente en `.build/mixed-sections-private/`, ignorado por Git. No se copiaron datos del documento real a fixtures ni a este informe.

## Documento TOGAF indicado en la aclaración

El usuario precisó el archivo `Informe togaf _autónoma_horario (2).docx`. Se probó exclusivamente ese DOCX en la carpeta indicada, el 23 de noviembre de 2026. Se abrió en Word oculto, de solo lectura, se exportó la referencia y se cerró sin guardar. XML y Word confirman **ocho secciones A4 alternadas**, con márgenes de aproximadamente 70,9 pt. La segunda y cuarta sección almacenan los márgenes como valores decimales en twips; Word los redondea a 70,85 pt.

El seguimiento específico, la nueva regresión sin datos personales y las alternativas con coste están en [Dibujos anclados](dibujos-anclados.md). Se concluyó que el caso completo requiere una modificación amplia de maquetación; no se presenta un parche puntual como solución.

La alternancia y los tamaños se conservan en las 31 hojas representadas por PDedalo a 360 y 900 px. Word exportó 30 páginas. Se inspeccionaron los tamaños de todas las hojas y se compararon visualmente las imágenes de las tres hojas afectadas con su referencia Word.

| Sección | Orientación | Páginas en Word | Páginas en la representación de PDedalo |
| --- | --- | --- | --- |
| 1 | Vertical | 1–9 | 1–9 |
| 2 | Horizontal | 10 | 10 |
| 3 | Vertical | 11–12 | 11–13 |
| 4 | Horizontal | 13 | 14 |
| 5 | Vertical | 14–20 | 15–22 |
| 6 | Horizontal | 21–28 | 23–29 |
| 7 | Vertical | 29 | 30 |
| 8 | Horizontal | 30 | 31 |

**El documento TOGAF sigue pendiente y no se considera corregido por la regresión sintética.** La descarga rasterizada se bloquea correctamente con `captureOverflow` en las hojas 1, 10 y 14. No se generó un PDF automático parcialmente recortado.

| Hoja en PDedalo | Evidencia de bloqueo |
| --- | --- |
| 1, vertical | Imagen flotante con borde derecho a unos 976 px dentro de un papel de 794 px. En Word cabe en la hoja. El dibujo usa posición relativa a la página, que el motor convierte en un desplazamiento relativo dentro del párrafo. |
| 10, horizontal | Dibujo de unos 1066 px de ancho que parte a 94 px: llega a 1160 px, fuera del papel de 1123 px. En el XML hay un desplazamiento horizontal negativo relativo a la columna; el motor no reproduce su posición en Word. |
| 14, horizontal | La altura de distribución llega a 850 px frente a 794 px de papel nominal. Hay un dibujo flotante relativo al párrafo. La medición no detecta rectángulos gráficos fuera de la hoja, pero el flujo del contenedor supera el papel; no se desactiva ese control para permitir exportar. |

El diagnóstico comparó el texto y las filas del HTML antes/después de la repaginación y se conservaron. Esto no certifica fidelidad con Word. La impresión de diagnóstico tiene 31 páginas y mantiene la alternancia, pero desplaza y recorta el logotipo y cambia tamaño/posición de los diagramas. **No se recomienda como salida equivalente a Word.** Esas diferencias se confirmaron visualmente en Word 1/10/13 frente a PDedalo 1/10/14, y mediante coordenadas de imágenes extraídas de ambos PDF.

La causa restante pertenece al posicionamiento y flujo de dibujos anclados de docx-preview (`relativeFrom="page"`, `column`, `paragraph`, offsets y ajuste de texto), no a una conversión global a vertical. No se normalizaron estos dibujos a mano ni se modificó el DOCX original para aparentar fidelidad. Se requiere una corrección específica de anclajes con su propia regresión antes de dar por aprobado este archivo. La corrección anterior de continuaciones por sección se conserva, al igual que el popup y la protección contra recortes.

Todos los informes JSON, PDF y PNG de este caso están únicamente en `.build/togaf-private/`, ignorado por Git. No se añadieron documentos privados ni imágenes del informe a `tests/fixtures/`. El PDF de impresión guardado allí es solo diagnóstico, con defectos conocidos.

## Pruebas y repetición

- **Aprobadas:** 28 pruebas de Node y `node tools/verify.mjs`.
- **Aprobada:** suite completa `node tools/check-pagination.mjs`, incluida la regresión nueva. Comprueba papel, márgenes, orden de los 60 marcadores, tablas/imágenes, seis pies rasterizados y las dimensiones de cada hoja del PDF automático y de impresión. El caso 13 de imagen fuera de hoja sigue bloqueado por `captureOverflow`.
- **Aprobada:** `PDEDALO_POPUP_SIZING_ONLY=1 node tools/check-popup.mjs`. Se conservaron las franjas de añadir, tarjetas compactas, altura adaptable y conversiones DOCX/imágenes en ambos temas y planes simulados. Además, el popup convirtió el sintético mixto a seis páginas y se comprobaron sus dimensiones por sección. No se modificaron archivos del popup durante esta corrección.
- Para ejecutar solo el nuevo caso: `$env:PDEDALO_SECTION_ONLY = '1'`, `node tools/check-pagination.mjs`, `Remove-Item Env:PDEDALO_SECTION_ONLY`. El script imprime la carpeta temporal con los PDF y `sections-report.json`.
- Para comparar manualmente: abre el sintético en Word, exporta a PDF y revisa las seis páginas contra ambas salidas de PDedalo. Usa los tamaños y márgenes de la tabla anterior. El diálogo nativo de impresión puede alterar márgenes, escala y tamaño; aquí se comprobó `Page.printToPDF`, no ese diálogo.

La documentación original de [docx-preview](https://github.com/VolodymyrBaydalka/docxjs#breaks) distingue saltos explícitos y cambios de sección de la repaginación en tiempo real. PDedalo añade su separación por bloques completos, pero sigue sin implementar el motor de composición de Word.

Pendientes: fidelidad general de líneas, tablas y campos; márgenes simétricos, secciones continuas complejas, herencia no explícita de encabezados/pies y alternancia par/impar al insertar páginas. No se afirma cobertura de esas variantes por esta muestra.
