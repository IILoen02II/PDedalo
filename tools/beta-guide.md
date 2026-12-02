# PDedalo Beta 0.2.1

PDedalo convierte DOCX, organiza, extrae, numera y une páginas de PDF, y convierte imágenes JPG o PNG a PDF en tu dispositivo.

## Instalar en Chrome

1. Extrae todo el archivo ZIP en una carpeta de tu equipo.
2. En Chrome, escribe `chrome://extensions` en la barra de direcciones y presiona Enter.
3. Activa **Modo de desarrollador** y haz clic en **Cargar descomprimida**.
4. Selecciona la carpeta **PDedalo Beta** que contiene `manifest.json`, junto a la carpeta **Ejemplos**.
5. Abre el menú de extensiones de Chrome, fija **PDedalo Beta** y pulsa su icono. Las seis herramientas están disponibles desde el inicio.

No necesitas Node, Git ni terminal. No selecciones la carpeta que contiene el ZIP ni **Extraido**: entra hasta **PDedalo Beta**, donde `manifest.json` está directamente dentro. **Ejemplos** está fuera de la extensión.

## Actualizar desde otra beta

1. Cierra las pestañas de PDedalo. Conserva aparte los PDF descargados. La selección y los cambios sin exportar solo están en memoria.
2. Sustituye el contenido de la carpeta instalada por el contenido de **PDedalo Beta** del ZIP nuevo y conserva la misma ruta. En `chrome://extensions`, pulsa **Recargar** y comprueba que la ficha indique **0.2.1**.
3. Si prefieres instalar en otra carpeta, quita primero la beta anterior desde `chrome://extensions` y luego carga la nueva.

Actualizar desde una versión anterior en la misma ruta conserva el tema y elimina el registro antiguo de activación en este dispositivo. Las herramientas funcionan sin cuenta, clave ni conexión.

## Probar con los ejemplos

1. **DOCX a PDF.** Elige un archivo de **Ejemplos/DOCX**. Pulsa **Convertir a PDF** y después **Descargar PDF**, o usa **Abrir conversión en una pestaña nueva** para revisarlo. Lee los avisos de conversión que aparezcan. El PDF descargado contiene imágenes. **Guardar mediante impresión** puede conservar texto seleccionable.
2. **Organizar, Extraer y Numerar.** Usa `paginas-sintetico.pdf` en **Ejemplos/PDF**. Mueve una página y deshaz el cambio, extrae `2–4, 7` o numera desde 5.
3. **Unir PDF.** Usa A, B y C de **Ejemplos/PDF**, reordénalos y comprueba el orden en el PDF resultante.
4. **Imágenes a PDF.** Carga los JPG y PNG de **Ejemplos/Imagenes**. Cada imagen ocupa una página y conserva sus proporciones. Comprueba que el orden coincida con las miniaturas.
5. **Lote DOCX.** Agrega los dos DOCX de ejemplo. Pulsa **Convertir 2 archivos** en el popup y **Descargar ZIP** cuando termine. El ZIP debe incluir dos PDF. La pestaña de lotes permite ver el progreso por archivo y cancelar.

Todos los archivos de **Ejemplos** son sintéticos.

El máximo es de 20 archivos por operación para lotes DOCX, unión de PDF y conversión de imágenes. Rigen también los límites de tamaño, páginas y memoria.

## Desinstalar y enviar comentarios

Abre `chrome://extensions` y pulsa **Quitar** en **PDedalo Beta**. Los PDF exportados siguen donde los guardaste.

Sigue `PRUEBAS.md` y usa los ejemplos sintéticos para informar fallos. Incluye la versión, el paso, el resultado esperado y el observado. La paginación DOCX y los márgenes de impresión pueden diferir de Word. Revisa el resultado antes de usarlo. Esta beta se comparte para revisión previa a la publicación.
