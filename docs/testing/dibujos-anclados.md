# Dibujos anclados y decisión sobre el motor

Fecha: **23 de noviembre de 2026**. Documento afectado: `Informe togaf _autónoma_horario (2).docx`. Estado: **fallo reproducido; documento no resuelto**. Se entrega el diagnóstico antes de una modificación amplia, conforme a la petición del usuario. En esta revisión solo se añadieron la muestra sintética, la regresión y esta documentación. No se modificó el motor de producción ni se cambiaron imágenes flotantes por imágenes en línea.

## Causa confirmada

El DOCX tiene ocho secciones A4 alternadas. Sus tamaños se conservan: el problema restante es la interpretación de los dibujos anclados dentro de esas secciones. El análisis parte de las propiedades XML y de la referencia de Word ya exportada en solo lectura, y las contrasta con las coordenadas y capturas registradas en Chrome. No usa contenido del informe en los ejemplos sintéticos.

| Dibujo y hoja PDedalo | Propiedades del DOCX | Interpretación del motor actual |
| --- | --- | --- |
| Logotipo, hoja 1 vertical | `relativeFrom="page"` en ambos ejes; desplazamientos X=160,39 pt e Y=18,40 pt; `wrapNone`; `behindDoc=1` | Conserva los números como CSS `left/top`, pero los aplica desde un contenedor relativo dentro del párrafo centrado. No resuelve el origen de página. La imagen sale por la derecha. |
| Diagrama, hoja 10 horizontal | X respecto de la columna: −44,27 pt; Y respecto del párrafo: +39 pt; `wrapSquare` con texto a ambos lados y distancias de 9 pt | El desplazamiento negativo no se aplica. El dibujo termina como `float:left` desde el margen del cuerpo y su ancho sobrepasa el papel. |
| Diagrama, hoja 14 horizontal | X respecto de la columna: +29,26 pt; Y respecto del párrafo: +26,25 pt; mismo ajuste cuadrado y distancias | Tampoco conserva los desplazamientos. El flotante participa en el flujo del contenedor y la altura total sobrepasa el papel, aunque sus rectángulos gráficos no salgan del borde inferior. |

En Word, por ejemplo, el segundo dibujo empieza aproximadamente a 26,60 pt del borde de la hoja: margen de columna de 70,87 pt menos 44,27 pt. No corresponde al margen del cuerpo como origen final. Extenderse dentro de un margen no equivale a salirse del papel.

La distribución fijada de [docx-preview](../../lib/docx-preview/vendor.js), funciones `parseDrawingWrapper` y `renderDrawing`, confirma el mecanismo:

- Lee `posX.relative` y `posY.relative`, pero no los utiliza para elegir un sistema de coordenadas al crear el CSS.
- `wrapNone` produce un contenedor de tamaño cero con posición relativa y los offsets `left/top`.
- `wrapSquare` no tiene una rama propia y termina como flotante izquierdo/derecho, sin aplicar los offsets ni las distancias de ajuste.
- `behindDoc` se lee, pero no se conserva como una regla de apilamiento en ese procesamiento.
- `renderDrawing` impone un contenedor relativo. No hay un gestor de anclas que se actualice cuando un párrafo cambia de hoja durante la repaginación de PDedalo.

La [documentación de `relativeFrom`](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.drawing.wordprocessing.horizontalposition.relativefrom?view=openxml-3.0.1) define la base de cada eje. [Anchor](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.drawing.wordprocessing.anchor?view=openxml-3.0.1) distingue objetos flotantes e imágenes en línea; [WrapSquare](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.drawing.wordprocessing.wrapsquare?view=openxml-3.0.1) describe su ajuste específico. Un desplazamiento CSS aislado no implementa esa combinación.

## Regresión sin datos personales

[17-dibujos-anclados-sintetico.docx](../../tests/fixtures/17-dibujos-anclados-sintetico.docx) contiene tres dibujos de cuadros azules y amarillos y texto artificial. Conserva los mecanismos geométricos anteriores: un ancla de página sin ajuste, dos anclas columna/párrafo con offsets negativos/positivos y ajuste cuadrado a ambos lados. La secuencia de secciones es vertical → horizontal → vertical → horizontal, con márgenes de 70,9 pt. No hay fotografías, diagramas, nombres ni texto del documento real. La muestra usa `wp:anchor`, no `wp:inline`.

Se genera mediante [create-fixtures.cjs](../../tools/create-fixtures.cjs). La regresión reside en [check-pagination.mjs](../../tools/check-pagination.mjs). La suite registra esta muestra como **limitación reproducida**, no como fidelidad aprobada.

| Comprobación ejecutada | Resultado real |
| --- | --- |
| Word, apertura de solo lectura y exportación del sintético | Referencia de cuatro hojas, con sus secciones conservadas |
| Representación Chrome | Cuatro hojas; desbordamientos en 1, 2 y 4, como las tres clases de fallo del documento real |
| Descarga automática | **Protección aprobada:** devuelve `captureOverflow`; no se genera un PDF rasterizado recortado |
| Impresión diagnóstica `Page.printToPDF` | **Fidelidad fallida:** cuatro hojas con colocación y escala distintas; la primera imagen queda recortada |
| Comparación visual | Se renderizaron ambos PDF con Poppler y se inspeccionaron las cuatro hojas lado a lado; también se extrajeron tamaños y coordenadas de imagen |
| Suite existente | 28 pruebas Node aprobadas; integridad aprobada; suite de paginación aprobada en sus controles, incluido el caso de seis hojas mixtas y el bloqueo de dibujos fuera de hoja |

Ejemplos de coordenadas extraídas del PDF sintético, en puntos:

| Hoja/dibujo | Word, izquierda/arriba | Impresión Chrome, izquierda/arriba |
| --- | --- | --- |
| 1 / página | 160,35 / 18,35 | 356,37 / 83,04, con recorte derecho |
| 2 / columna negativa | 26,65 / 109,90 | 62,12 / 67,35 |
| 4 / columna positiva | 100,15 / 97,15 | 62,12 / 67,35 |

El ancho del segundo dibujo impreso fue aproximadamente 697 pt frente a 799 pt en Word. La igualdad del número de páginas no demuestra fidelidad. La impresión no se propone como vía para evitar el bloqueo de recortes.

Para repetir solo el caso desde PowerShell:

```powershell
$env:PDEDALO_ANCHOR_ONLY = '1'
node tools/check-pagination.mjs
Remove-Item Env:PDEDALO_ANCHOR_ONLY
```

El script imprime la carpeta temporal con `anchors-report.json` y el PDF de impresión diagnóstica. No genera una salida rasterizada si hay desbordamiento. Para la referencia Word, abre el sintético y exporta una copia PDF, sin guardar cambios en el DOCX.

Las comparaciones de esta revisión están en `.build/anchored-drawings/`. Los diagnósticos del documento real permanecen en `.build/togaf-private/`. Ambos directorios están fuera de Git. No se añadió una copia del DOCX real al repositorio.

## Viabilidad y alcance de una corrección

**Una corrección puntual no resuelve de forma segura los tres dibujos.** Es viable investigar una implementación local sobre el motor actual, pero el caso completo requiere trabajo de maquetación amplio:

1. Mantener la identidad del dibujo, el párrafo de anclaje y la sección al representar el XML, sin emparejar por orden global de imágenes ni por nombres del documento.
2. Resolver coordenadas de página, margen, columna y párrafo, incluidos offsets negativos, distancias al texto, orden de apilamiento y orientación de la sección.
3. Crear áreas de exclusión para el texto de `wrapSquare`, incluidas ambas bandas laterales cuando hay espacio. `position:absolute` por sí solo permite solapamientos; `float:left` no conserva la posición arbitraria.
4. Recalcular posición y flujo al añadir hojas, mover párrafos o cambiar el contenido de sección. Verificar impresión y captura sobre la misma maqueta y evitar ciclos de repaginación.
5. Ampliar las regresiones con múltiples dibujos, anclas repetidas, texto alrededor, cambios de página y márgenes. Mantener el bloqueo si una combinación no está soportada.

Un parche limitado al logotipo `wrapNone/page` podría estudiarse por separado, pero **no resolvería TOGAF**. No se aplicó un parche basado en esas coordenadas concretas, no se redujeron imágenes para hacerlas caber y no se forzaron las 31 hojas de PDedalo a las 30 de Word.

## Alternativas locales y coste estimado

Estimaciones propias de ingeniería para una persona con experiencia, en horas de trabajo. No son presupuestos comerciales ni garantías; incluyen implementación y validación básica, y pueden aumentar con nuevos DOCX. No incluyen licencias, firma de instaladores ni mantenimiento a largo plazo. El coste monetario depende de la tarifa por hora.

| Alternativa | Prueba de viabilidad | Implementación y validación estimadas en total | Consecuencias |
| --- | --- | --- | --- |
| Ampliar docx-preview y la repaginación de PDedalo para estos anclajes | 24–40 h | 80–160 h | Mantiene procesamiento dentro del navegador y el empaquetado actual. Necesita un subsistema de anclas/exclusión; no equivale a reproducir todo Word. Coste de mantenimiento propio. |
| Complemento local que use Word instalado, en Windows | 8–16 h | 40–80 h | La referencia de este documento ya se obtuvo con Word y tuvo 30 páginas. Requiere Word disponible, una aplicación auxiliar, instalación y comunicación nativa; deja de ser una extensión autónoma. |
| Complemento local con LibreOffice en modo sin interfaz | 16–24 h | 56–112 h | Alternativa local a Word que debe probarse primero con TOGAF. No se ejecutó LibreOffice en esta revisión ni se garantiza fidelidad. También exige aplicación auxiliar e instalación. |

Chrome exige un host instalado y el permiso `nativeMessaging` para la [comunicación con aplicaciones nativas](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging). La [documentación de LibreOffice](https://help.libreoffice.org/latest/en-US/text/shared/guide/start_parameters.html) describe ejecución sin interfaz y conversión por línea de comandos. Estas integraciones requerirían autorización para ampliar permisos, dependencias y alcance. Además, hay que definir el tratamiento de archivos temporales locales, distinto del procesamiento actual en memoria. No se implementó ninguna.

Si el requisito de trabajar únicamente dentro del navegador se mantiene, la opción compatible es evaluar primero el prototipo acotado del motor actual y decidir con sus resultados antes de invertir el total estimado. Si prima la fidelidad de este documento y se acepta una aplicación instalada, Word es la referencia ya comprobada en este equipo. La exportación manual desde Word es la alternativa inmediata sin modificar PDedalo.

**Decisión de esta entrega:** detenerse antes de la modificación amplia. Se conservan popup, secciones mixtas, permisos, CSP y protección contra recortes. El documento sigue pendiente de corrección de anclajes; no hay nueva distribución que se anuncie como solución ni publicación de cambios.
