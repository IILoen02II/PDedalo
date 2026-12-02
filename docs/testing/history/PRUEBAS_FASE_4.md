# Fase 4: conversión por lotes

**Fase 4 completada.** El usuario confirmó que pasaron todos los casos manuales de la fase en Chrome, incluidas la acumulación de archivos en cola y la cancelación. Esta confirmación se registra como evidencia manual reportada por el usuario. En esta fase, el lote se probó en una copia de desarrollo separada. Los documentos de prueba son sintéticos.

Esta matriz describe la distribución al cierre de la fase 4. La distribución actual incorpora el lote protegido por licencia. Consulta [la fase 5](PRUEBAS_FASE_5.md).

## Preparar las copias

1. En la raíz, ejecuta `node tools/build-extension.mjs development`.
2. En `chrome://extensions`, activa **Modo de desarrollador** y pulsa **Cargar descomprimida**. Selecciona la carpeta exacta que imprimió el comando, dentro de `.build/`.
3. Abre el popup de la copia **DOCX a PDF (desarrollo)**, pulsa **Abrir herramienta** y luego **Abrir conversión por lotes (desarrollo)**. Puedes volver al flujo individual desde el lote.

Para preparar la distribución, usa `node tools/build-extension.mjs distribution`. Comparte solo la carpeta generada por ese comando. Las dos copias se generan en carpetas nuevas; no se necesita instalar dependencias.

## Pruebas automáticas

- `node --test`: 19 aprobadas (15 existentes y 4 nuevas). Se verificaron el procesamiento secuencial, el aislamiento de errores, los nombres repetidos, la limpieza, la cancelación y el reinicio, los límites y la exclusión del lote en distribución. Las pruebas unitarias combinan archivos sintéticos y JSZip real con un motor de representación simulado.
- `node tools/verify.mjs`: integridad de las cuatro bibliotecas, licencias, sintaxis, referencias locales y búsqueda de llamadas directas a código dinámico.

## Ejecutado en Chrome sin ventana

`node tools/check-pagination.mjs --batch` ejecutó la página y el motor reales de la copia de desarrollo, servidos en bucle local con la CSP del manifiesto. Los recursos se cargaron antes de activar **Offline** por DevTools Protocol. No se instaló la extensión en esta prueba.

- **Aprobado:** una suelta simulada con dos DOCX válidos llamados `Informe ñ.docx`, un DOCX dañado y uno con desbordamiento. Se descargó el ZIP en modo Offline; su CRC era correcto y solo incluía `Informe ñ.pdf` e `Informe ñ (2).pdf`, ambos con cabecera PDF. Cada archivo excluido mostró su motivo y el marco quedó vacío.
- **Aprobado:** se añadió `05-cincuenta-paginas` con el selector y `01-simple` mediante un arrastre simulado en una segunda acción. Ambos conservaron su orden. Durante la captura del primero, el segundo seguía en espera. Al cancelar, quedó marcado como cancelado, el marco se limpió y **Descargar ZIP** quedó deshabilitado. Un nuevo lote con solo `01-simple` completó la conversión y habilitó la descarga.
- **Aprobado:** con ambos archivos ya en cola, añadir 19 más superó el máximo de 20 y soltar un archivo sintético de 80 MiB superó el límite acumulado de entrada. En cada caso apareció el motivo correspondiente y se conservó la cola anterior. El límite acumulado de PDF se verificó en Node con un umbral reducido.

## Matriz manual aprobada en Chrome

Usa los archivos de `tests/fixtures/` (nombres terminados en `-sintetico.docx`). Para probar duplicados, copia `01-simple-sintetico.docx` y `03-saltos-sintetico.docx` a dos carpetas distintas y renombra ambos como `Informe ñ.docx`. Añade uno desde cada carpeta en dos acciones separadas.

| Caso | Acción | Resultado esperado |
|---|---|---|
| Selector, arrastre y descarga local | Abre la vista de lote. En DevTools → Network activa **Offline** después de que cargue la página. Selecciona o arrastra `01-simple`, `08-danado`, `04-largo-sin-saltos` y `03-saltos`. Convierte y descarga el ZIP. | Se resaltará la zona de suelta. El ZIP abre y contiene solo los dos PDF correctos. Las filas del dañado y del largo muestran el motivo. |
| Cola, cancelación y reinicio | Selecciona solo `05-cincuenta-paginas`. En una segunda acción, arrastra solo `01-simple`. Pulsa **Convertir lote** y luego **Cancelar** cuando la primera fila muestre «Capturando página». Selecciona después solo `01-simple` y vuelve a convertir. | La cola muestra primero el documento de 50 páginas y después el simple. El segundo no empieza y **Descargar ZIP** queda deshabilitado tras cancelar. El nuevo lote solo muestra el documento simple y habilita la descarga al terminar. |
| Separación de las copias | Carga la carpeta de distribución desde `chrome://extensions`. Abre su herramienta. | Solo aparece la conversión individual y funciona como antes. |

## Límites y comportamiento

- Los valores en `dev/batch/config.js` permiten hasta 20 archivos, 80 MiB de entrada total y 100 MiB acumulados de PDF. También se conservan los límites por archivo y de captura del flujo individual.
- Cada selección o arrastre añade archivos al final de la cola. Si la suma de los archivos nuevos y los que ya están en cola supera el límite de cantidad o entrada, se rechaza la nueva selección completa y se conserva la cola anterior. Si un PDF haría superar el límite de salida, se omite y los archivos siguientes aún se procesan. El límite de salida cuenta bytes de PDF aceptados, no el pico de memoria ni las cabeceras del ZIP.
- Al cancelar se dejan de iniciar documentos y se descartan los resultados parciales. La cancelación es cooperativa: una lectura, representación, captura o empaquetado ya en curso puede tardar en devolver el control. Los recursos de representación se limpian al terminar cada archivo.
- El ZIP usa el JSZip parcheado ya incluido y se prepara en memoria. No se cambiaron la CSP ni los permisos. La activación comercial queda fuera de esta fase.
