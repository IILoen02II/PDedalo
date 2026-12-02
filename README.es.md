<p align="center"><img src="docs/assets/pdedalo.png" alt="PDedalo" width="620"></p>

[Read in English](README.md)

**PDedalo 0.2.1 — en preparación para Chrome Web Store.**

PDedalo es una extensión de Chrome para trabajar con archivos DOCX, PDF, JPG y PNG en tu dispositivo. Las seis herramientas son gratuitas y funcionan sin conexión, cuenta, clave ni créditos de uso.

## Herramientas

| Herramienta | Qué puedes hacer |
| --- | --- |
| DOCX a PDF | Previsualiza, descarga o imprime un DOCX. Convierte hasta 20 DOCX por lote y descarga en un ZIP los PDF generados correctamente. |
| Organizar páginas | Reordena, gira o elimina páginas. Deshaz cambios, restaura el orden original o guarda una copia. |
| Extraer páginas | Selecciona miniaturas o escribe un rango y guarda un PDF aparte. |
| Numerar páginas | Elige el número inicial y su posición en el pie. |
| Unir PDF | Une hasta 20 PDF. Reordénalos con el ratón o el teclado. |
| Imágenes a PDF | Convierte hasta 20 JPG o PNG. Reordena o quita imágenes antes de exportar. |

Las imágenes se ajustan a páginas A4 sin recortes ni cambios de proporción. Consulta las [limitaciones conocidas](LIMITACIONES.md), los [límites de DOCX](js/config.js) y los [límites de PDF e imágenes](js/compose-config.js) para conocer los topes de tamaño, páginas, memoria y captura.

## Donaciones voluntarias

Todas las funciones están disponibles para todos. Donar no desbloquea funciones ni da ventajas.

**[Donar por PayPal](https://paypal.me/IILoenII)**

## Uso de PDedalo

El icono de la extensión abre un menú compacto de dos columnas con las seis herramientas. DOCX a PDF e Imágenes a PDF funcionan dentro del popup. Selecciona o arrastra archivos; las selecciones sucesivas se agregan a la lista, donde puedes quitar archivos. Cuando hay archivos, una franja compacta **+ Añadir archivos** sustituye a la zona de carga inicial. Mantén el popup abierto hasta descargar: si Chrome lo cierra, la operación se interrumpe y se pierde la selección temporal.

Con un DOCX, pulsa **Convertir a PDF**. Con varios, **Convertir N archivos** prepara un ZIP con los PDF que se pudieron generar. En la pestaña de lotes puedes ver el estado de cada archivo y cancelar. Si un documento falla, se informa del error y se procesan los demás.

El popup, la vista individual y la pestaña de lotes muestran los avisos de conversión, por ejemplo los elementos omitidos o las referencias externas bloqueadas. En un lote, los avisos generales aparecen una sola vez y los demás se asocian a su archivo. Revísalos antes de usar el PDF.

Usa **Abrir conversión en una pestaña nueva** para continuar en la herramienta completa sin volver a seleccionar archivos. Con un solo DOCX, desde ahí puedes ver la vista previa e imprimirlo. La vista previa permanece oculta hasta que haya un documento válido listo. El PDF automático de DOCX contiene páginas rasterizadas: su texto no se puede seleccionar ni buscar. **Guardar mediante impresión** abre el diálogo de Chrome y puede conservar texto seleccionable. Revisa tamaño de papel, escala, márgenes y encabezados y pies del navegador antes de guardar.

Las demás herramientas PDF se abren en pestañas completas. Su navegación compartida mantiene visibles las seis herramientas, con hasta cuatro botones por fila cuando hay espacio. Un clic normal cambia de herramienta en la misma pestaña; Organizar, Extraer y Numerar conservan el PDF cargado y las modificaciones compatibles. El popup conserva **Volver al menú**. Los enlaces explícitos de nueva pestaña transfieren localmente las selecciones admitidas y su orden.

## Limitaciones de conversión

El DOCX se representa como HTML/CSS mediante docx-preview, no con el motor de distribución de Word. La paginación, los márgenes, las fuentes, las tablas, los encabezados, los pies y el contenido complejo pueden diferir de Word. Se manejan secciones verticales y horizontales mezcladas cuando se puede identificar su distribución, pero esto no garantiza el número de páginas ni las posiciones originales.

**Los dibujos anclados siguen siendo un problema conocido sin resolver.** No se reproducen por completo las posiciones relativas a página, columna o párrafo, los desplazamientos y el ajuste de texto. Las imágenes pueden moverse, solaparse o recortarse; se reprodujo con un documento sintético y se comparó con Word. La exportación automática se detiene cuando detecta riesgo de recorte, pero la detección es heurística y no cubre todos los problemas. La impresión también puede mover o recortar contenido y no repara la representación. Ninguna salida garantiza una copia idéntica al original. Compara los resultados importantes con su fuente; que coincida el número de páginas no demuestra fidelidad.

Consulta las [limitaciones conocidas](LIMITACIONES.md) para los límites técnicos y las características no admitidas.

## Procesamiento local y dependencias

Los documentos, las vistas previas, los PDF y los ZIP se procesan en memoria con bibliotecas locales. Las referencias externas del documento se filtran antes de representar. La aplicación no guarda su contenido de forma persistente ni lo registra en consola. La extensión guarda localmente tu preferencia de tema. Los archivos que se transfieren entre vistas permanecen en memoria. Chrome y el usuario administran los archivos descargados.

Las dependencias incluidas son docx-preview 0.4.1, html2canvas 1.4.1, jsPDF 4.2.1, JSZip 3.10.2, PDF.js 6.5.438 y pdf-lib 1.17.1. Consulta las [bibliotecas y sus avisos de licencia](lib/README.md). Space Grotesk y Space Mono son locales e incluyen sus licencias; consulta los [recursos visuales](assets/README.md).

La ejecución incluye un derivado reproducible de JSZip que rechaza callbacks de texto con un `TypeError` y conserva los callbacks de función. La distribución original queda fuera del paquete de ejecución. El [script del parche](tools/patch-jszip.mjs) verifica los hashes SHA-256 del original y del derivado contra [INTEGRITY.json](lib/INTEGRITY.json); el [script de restauración](tools/restore-vendor.ps1) obtiene la fuente fijada y aplica el parche.

## Desarrollo e instalación local

Estas instrucciones son para desarrolladores y probadores, no para instalar desde Chrome Web Store. Los scripts de empaquetado requieren Node.js, pero cargar una carpeta ya preparada no lo necesita.

Desde la raíz del proyecto:

```powershell
node tools/build-extension.mjs distribution
```

Usa la carpeta de salida que imprime el comando. La compilación usa los archivos del repositorio y funciona sin cuenta ni archivo de configuración.

Abre `chrome://extensions`, activa **Modo de desarrollador**, elige **Cargar descomprimida** y selecciona la carpeta generada que contiene `manifest.json`. Tras actualizar sus archivos, recarga la extensión y vuelve a abrir sus vistas. No distribuyas el repositorio de trabajo ni mantengas dos instalaciones de prueba activas por accidente.

Para un ZIP separado **PDedalo Beta** para probadores, usa `node tools/build-beta.mjs`. Consulta la [guía de instalación y actualización](tools/beta-guide.md) y la [lista para probadores](tools/beta-checklist.md), en español. Para reproducir JSZip, usa `node tools/patch-jszip.mjs <dist/jszip.js-original> <archivo-de-salida>`.

## Estado del proyecto y verificación

La versión 0.2.1 se está preparando para su envío a la tienda. Al actualizar desde una versión anterior, la extensión elimina localmente el registro antiguo de activación y conserva la preferencia de tema. Los [procedimientos de pruebas](docs/testing/README.md) cubren la instalación, la actualización, el uso sin conexión y la verificación del ZIP.

El [índice de pruebas](docs/testing/README.md) enlaza los procedimientos actuales, los comandos reales y las evidencias históricas, sin convertir el cierre de fases anteriores en una garantía de compatibilidad universal. La [revisión para publicación](docs/testing/publication-review.md) recoge los hallazgos de privacidad del repositorio. La publicación en Chrome Web Store sigue pendiente.

## Licencia

El código de PDedalo está disponible bajo la [PolyForm Noncommercial License 1.0.0](LICENSE.md). Puedes usarlo, estudiarlo, modificarlo y compartirlo con cualquier fin no comercial. No se permite venderlo ni usarlo comercialmente. Las bibliotecas de `lib/` y las fuentes de `assets/` conservan sus propias licencias.
