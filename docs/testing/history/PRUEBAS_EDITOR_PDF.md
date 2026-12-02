# Organizar páginas PDF

## Verificado

- `node --test` aprobó las 25 pruebas anteriores y una regresión del editor para conservar giros, restaurar solo las páginas presentes, recuperar un borrado e impedir eliminar la última página.
- `node tools/verify.mjs` comprobó las referencias locales, la sintaxis, los hashes y los avisos de las distribuciones empaquetadas. El editor usa un módulo local de PDF.js para dibujar las miniaturas en la misma página y desactiva WebAssembly. La página del editor impide conexiones de red.
- `node tools/check-popup.mjs` abrió el popup real de Chrome por DevTools y abrió el editor en otra pestaña desde **Organizar páginas**. Verificó el menú compartido en ambos temas, dos columnas en la pantalla principal y dos o cuatro en el editor según el ancho.
- La prueba recargó el editor en Offline y generó un PDF sintético de tres páginas con distintos colores, textos y tamaños. Verificó las tres miniaturas, el movimiento con Enter, el giro, el borrado, **Deshacer**, **Restaurar el orden original** y la protección de la última página. Descargó la copia y la abrió de nuevo con PDF.js en Chrome. La copia contenía las páginas originales 3 y 2, con giros de 90° y 0° y texto extraíble. El original conservó sus tres páginas y sus giros de 0°. No se observaron solicitudes externas ni errores de CSP en la sesión del editor.
- La prueba del popup repitió la conversión y vista previa de DOCX en Gratis y Pro y comprobó un ZIP con dos PDF con licencia simulada. `node tools/check-pagination.mjs --pro` comprobó que se sigue invocando la impresión de DOCX mediante un diálogo simulado.

## Navegación y vista previa DOCX

En Chrome con interfaz visible, `node tools/check-popup.mjs` disparó por DevTools la acción del icono y verificó el menú inicial de seis opciones, dos columnas y tres filas, sin desbordamiento horizontal en claro y oscuro. **DOCX a PDF** abrió el formulario en el mismo popup y **Volver al menú** devolvió el foco al botón. **Organizar páginas** abrió su editor en otra pestaña.

En la pestaña completa se comprobó el cambio entre menú y formulario, la entrega del DOCX desde el popup y la descarga. La sección de vista previa permaneció oculta sin documento, apareció tras representar un DOCX válido y volvió a ocultarse al quitarlo o al fallar la representación. La validación automática también cubrió el estado de carga con la sección oculta. El lote Pro se probó con licencia simulada y la invocación de impresión con diálogo simulado.

La prueba del popup también verificó que los accesos al menú principal, a la conversión con y sin archivos y al editor abren una pestaña nueva, visible y activa. En Gratis se conservaron dos DOCX en orden y se pudo quitar uno para continuar. Con Pro simulado, los dos archivos abrieron el lote y produjeron un ZIP.

## Extraer y numerar

- **Extracción.** Chrome abrió **Extraer páginas** en otra pestaña desde el popup y el menú principal. En Offline, hacer clic en la miniatura actualizó el campo de rango. `2–9` se rechazó y deshabilitó la exportación. `2–4, 7` marcó cuatro miniaturas y la copia reabierta contenía las páginas originales 2, 3, 4 y 7. Tras intercambiar las dos primeras en **Organizar páginas**, el rango `1–2` exportó primero la página original 2 y después la 1.
- **Numeración.** Chrome abrió la herramienta en la pestaña principal desde ambos menús. La vista previa quedó oculta hasta cargar el PDF. En Offline se comprobó la miniatura con número 5 y se exportó ahí mismo. **Abrir en una pestaña nueva** recuperó el PDF y los ajustes mediante la transferencia local. Se reabrieron las tres copias para comprobar los números 5–11 en el pie, con alineación izquierda, centro y derecha. Se comprobó la posición tras la rotación en páginas verticales, horizontales y giradas a 90°, 180° y 270°. El documento también incluía una página con recorte.
- **Automatización.** `node --test` aprobó 28 pruebas. `node tools/verify.mjs` comprobó la integridad de los recursos locales. Para repetir solo estos recorridos de Chrome, define `PDEDALO_PDF_ONLY=1` antes de ejecutar `node tools/check-popup.mjs`.

## Unir PDF e Imágenes a PDF

- **Unir en Gratis.** Chrome en modo Offline conservó A y B cuando se intentó agregar un PDF dañado y un tercer PDF. Identificó ambos archivos por nombre y mostró los recuentos de una y dos páginas. Tras **Intercambiar orden** y transferir la lista a otra pestaña, la copia reabierta contenía B1, B2, A1.
- **Unir en Pro.** Con una activación simulada ya registrada y Chrome en Offline, se cargaron A, B y C, se movió C con **Subir** y se reabrió una copia de seis páginas en el orden C1, C2, C3, A1, B1, B2.
- **Imágenes a PDF.** Gratis rechazó la segunda imagen y se comprobó que la imagen individual de ambos planes se representa de forma idéntica. Con Pro simulado se reordenaron tres miniaturas JPG y PNG, se transfirieron a otra pestaña activa y se reabrió la copia. Cada imagen ocupó su propia página, en el orden elegido, con sus proporciones y las cuatro esquinas visibles. Tras desactivar, el mismo acceso directo bloqueó la exportación de tres archivos y permitió continuar al dejar uno.
- **Límites.** Hasta 20 archivos Pro y 80 MiB en total. Unir admite hasta 50 MiB y 200 páginas por documento y hasta 400 páginas combinadas. Imágenes admite hasta 20 MiB por imagen, 24 megapíxeles y 8 192 px por lado. El PDF de imágenes usa A4 vertical u horizontal según la imagen, con márgenes de 24 puntos. Las imágenes grandes se reducen a 2 000 px en el lado mayor y los JPG se vuelven a codificar.
- Para repetir los recorridos nuevos, define `PDEDALO_COMPOSE_ONLY=1` y ejecuta `node tools/check-popup.mjs`. Con `PDEDALO_PDF_SAMPLES` puedes guardar los originales sintéticos y sus copias en la carpeta que elijas.

## Navegación persistente

La revisión de navegación reemplaza los accesos de regreso de las pestañas completas por el menú compartido. El popup conserva su regreso al menú compacto. Los enlaces dentro de las pestañas completas se abren en la misma pestaña con un clic normal, y conservan sus URL para abrirlos voluntariamente en otra pestaña mediante Chrome.

En Chrome con interfaz visible, `node tools/check-popup.mjs` recorrió DOCX, Organizar, Extraer, Numerar, Unir e Imágenes desde una sola pestaña y comprobó que el número de pestañas permaneciera constante y la herramienta activa estuviera marcada. Después de mover, girar y eliminar páginas, verificó la conservación del PDF, el orden visible, los giros, las páginas elegidas y los ajustes de numeración. También probó Atrás y Adelante y los accesos del popup.

Pasaron las 28 pruebas de Node, la integridad, los flujos de conversión y exportación sin conexión y la prueba de teclado e invocación de impresión con diálogo simulado. Queda revisar con el ratón el menú persistente en tu Chrome y la confirmación nativa al abandonar una página con trabajo. La misma vista conserva sus documentos al cambiar de herramienta sin recargarla.

## Alcance y revisión manual

El editor admite PDF sin contraseña de hasta 50 MB y 200 páginas. Algunas miniaturas pueden quedar incompletas si requieren fuentes, mapas de caracteres o decodificadores opcionales de PDF.js. La copia conserva el contenido de las páginas, pero puede perder propiedades de nivel de documento, como marcadores, formularios interactivos o firmas. El archivo original queda intacto.

1. Carga la carpeta generada por `node tools/build-extension.mjs distribution` en **Cargar descomprimida**. Pulsa el icono de PDedalo y abre **Organizar PDF**.
2. Selecciona `editor-sintetico.pdf`. En las tarjetas, usa Tab y Enter en **Subir** o **Bajar**. Gira una página, elimina otra y pulsa **Deshacer**. Vuelve a eliminarla, altera el orden de las dos restantes y pulsa **Restaurar el orden original**. Deben reordenarse conservando el giro y el borrado.
3. Pulsa **Guardar una copia**. Abre el resultado en el visor nativo de Chrome y revisa el orden y los giros. Comprueba el selector nativo, el foco y el menú al cambiar entre tema claro y oscuro.
4. Para revisar **Extraer páginas** y **Numerar páginas**, usa `paginas-sinteticas.pdf`. Escribe `2–4, 7` y abre la copia de cuatro páginas. Después numera desde 5, cambia la alineación y compara las miniaturas con el PDF del visor nativo. Prueba **Abrir en una pestaña nueva** con el PDF seleccionado y verifica que conserva el archivo y los ajustes.
5. Para la revisión manual de **Unir PDF** e **Imágenes a PDF**, activa tu clave de Test mode en el paquete de distribución. Elige los archivos con el selector nativo, mueve una tarjeta con el ratón y verifica el orden al abrir la descarga en el visor nativo de Chrome. La prueba automatizada usó una licencia y eventos de arrastre simulados.
