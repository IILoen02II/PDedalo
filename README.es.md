<p align="center"><img src="docs/assets/banner.png" alt="PDedalo PDF: tus PDF se quedan en tu dispositivo" width="860"></p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/fdgpgnndlkkhkehokopdeaflejkdhai"><img src="https://img.shields.io/badge/Disponible_en-Chrome_Web_Store-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Disponible en Chrome Web Store"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/precio-gratis-2ea44f" alt="Gratis">
  <img src="https://img.shields.io/badge/funciona-sin_conexi%C3%B3n-2ea44f" alt="Funciona sin conexión">
  <a href="PRIVACY.md"><img src="https://img.shields.io/badge/datos_recopilados-ninguno-2ea44f" alt="Datos recopilados: ninguno"></a>
</p>

<p align="center"><a href="README.md">Read in English</a></p>

PDedalo es una extensión de Chrome para trabajar con archivos DOCX, PDF, JPG y PNG **en tu dispositivo**. Las once herramientas son gratuitas y funcionan sin conexión, sin cuenta y sin límites de uso.

**[Instalar desde Chrome Web Store](https://chromewebstore.google.com/detail/fdgpgnndlkkhkehokopdeaflejkdhai)**

<p align="center"><img src="docs/assets/screenshots/1-herramientas.png" alt="Menú de PDedalo con las once herramientas" width="760"></p>

## Herramientas

| Herramienta | Qué puedes hacer |
| --- | --- |
| DOCX a PDF | Previsualiza, descarga o imprime un DOCX. Convierte hasta 20 DOCX por lote y descarga en un ZIP los PDF generados correctamente. |
| Organizar páginas | Reordena, gira o elimina páginas. Deshaz cambios, restaura el orden original o guarda una copia. |
| Extraer páginas | Selecciona miniaturas o escribe un rango y guarda un PDF aparte. |
| Numerar páginas | Elige el número inicial y su posición en el pie. |
| Unir PDF | Une hasta 20 PDF. Reordénalos con el ratón o el teclado. |
| Imágenes a PDF | Convierte hasta 20 JPG o PNG. Reordena o quita imágenes antes de exportar. |
| Dividir PDF | Divide un PDF por rangos (`1–3, 4–7, 8`), cada N páginas o una página por archivo. Varias partes salen en un ZIP. |
| PDF a imágenes | Guarda cada página (o un rango) como PNG o JPG a 96, 150 o 300 ppp, en un ZIP. |
| Marca de agua | Estampa un texto o una imagen sobre las páginas elegidas, con opacidad, giro, tamaño y posición. Es un dibujo sobre la página, no una protección. |
| Superponer PDF | Coloca las páginas de un segundo PDF (membrete, sello o fondo) encima o debajo de las del primero. |
| Firma visual | Dibuja o carga una imagen de tu firma y colócala en una página. **No es una firma digital**: no acredita tu identidad ni protege el documento. |

Las imágenes se ajustan a páginas A4 sin recortes ni cambios de proporción. Consulta las [limitaciones conocidas](LIMITACIONES.md), los [límites de DOCX](js/config.js) y los [límites de PDF e imágenes](js/compose-config.js) para conocer los topes de tamaño, páginas, memoria y captura.

## Capturas

<table>
  <tr>
    <td><img src="docs/assets/screenshots/2-docx-a-pdf.png" alt="DOCX a PDF: documento convertido, con su vista previa y el botón de descarga"></td>
    <td><img src="docs/assets/screenshots/3-organizar-paginas.png" alt="Organizar páginas: seis miniaturas y la barra para mover, girar y eliminar"></td>
  </tr>
  <tr>
    <td><img src="docs/assets/screenshots/4-imagenes-a-pdf.png" alt="Imágenes a PDF: tres imágenes en orden de salida"></td>
    <td><img src="docs/assets/screenshots/5-firma-visual.png" alt="Firma visual en tema oscuro: firma dibujada y colocada en una página"></td>
  </tr>
</table>

## Privacidad

**PDedalo no recopila ningún dato.** Tus archivos nunca salen de tu equipo:

- Todo se procesa en memoria dentro de Chrome, con bibliotecas incluidas en la extensión.
- La extensión no puede conectarse a internet: su política de seguridad bloquea toda conexión de red.
- Sin cuentas, analíticas, cookies ni publicidad.
- Solo guarda localmente tu preferencia de tema.

Lee la [política de privacidad](PRIVACY.md) completa.

## Reportar un problema o sugerir una mejora

¿Algo no se convirtió bien o falta una función? [Abre un issue](https://github.com/IILoen02II/PDedalo/issues) y cuéntanos qué pasó. Si es posible, describe el tipo de documento y los pasos para reproducirlo. **No adjuntes documentos con información personal o confidencial.**

## Donaciones voluntarias

Todas las funciones están disponibles para todos. Donar no desbloquea funciones ni da ventajas; solo ayuda a mantener el proyecto.

**[Donar por PayPal](https://paypal.me/IILoenII)**

## Uso de PDedalo

El icono de la extensión abre un menú compacto de dos columnas con las once herramientas. DOCX a PDF e Imágenes a PDF funcionan dentro del popup. Selecciona o arrastra archivos; las selecciones sucesivas se agregan a la lista, donde puedes quitar archivos. Cuando hay archivos, una franja compacta **+ Añadir archivos** sustituye a la zona de carga inicial. Mantén el popup abierto hasta descargar: si Chrome lo cierra, la operación se interrumpe y se pierde la selección temporal.

Con un DOCX, pulsa **Convertir a PDF**. Con varios, **Convertir N archivos** prepara un ZIP con los PDF que se pudieron generar. En la pestaña de lotes puedes ver el estado de cada archivo y cancelar. Si un documento falla, se informa del error y se procesan los demás.

El popup, la vista individual y la pestaña de lotes muestran los avisos de conversión, por ejemplo los elementos omitidos o las referencias externas bloqueadas. En un lote, los avisos generales aparecen una sola vez y los demás se asocian a su archivo. Revísalos antes de usar el PDF.

Usa **Abrir conversión en una pestaña nueva** para continuar en la herramienta completa sin volver a seleccionar archivos. Con un solo DOCX, desde ahí puedes ver la vista previa e imprimirlo. La vista previa permanece oculta hasta que haya un documento válido listo.

La pestaña DOCX a PDF y la de lotes convierten con **LibreOffice incluido en la extensión**: el PDF conserva el texto seleccionable y los números de página del índice se recalculan como hace Word al exportar. El motor arranca al abrir la conversión y tarda unos segundos la primera vez. Si no responde a tiempo, se usa el motor anterior y se avisa. El popup usa siempre el motor anterior, cuyo PDF contiene páginas rasterizadas: su texto no se puede seleccionar ni buscar. **Guardar mediante impresión** abre el diálogo de Chrome con la vista previa; revisa tamaño de papel, escala, márgenes y encabezados y pies del navegador antes de guardar.

Las demás herramientas PDF se abren en pestañas completas. Su navegación compartida reúne las once herramientas en una barra superior; en pantallas chicas la barra se desliza. En Organizar, elige una página y usa la barra de acciones, o arrástrala a su nuevo lugar. Un clic normal cambia de herramienta en la misma pestaña; Organizar, Extraer y Numerar conservan el PDF cargado y las modificaciones compatibles. El popup conserva **Volver al menú**. Los enlaces explícitos de nueva pestaña transfieren localmente las selecciones admitidas y su orden.

## Limitaciones de conversión

LibreOffice no es Word: el número de páginas y algunos saltos pueden diferir, sobre todo con tablas largas o muchas secciones, y las fuentes de Microsoft se sustituyen por equivalentes con las mismas medidas. Las imágenes mayores que la hoja se recortan al borde (se avisa). Consulta la [prueba del motor LibreOffice](docs/testing/motor-libreoffice.md).

El motor anterior representa el DOCX como HTML/CSS mediante docx-preview. Con él, la paginación, los márgenes, las fuentes, las tablas, los encabezados, los pies y el contenido complejo pueden diferir más de Word. Se manejan secciones verticales y horizontales mezcladas cuando se puede identificar su distribución, pero esto no garantiza el número de páginas ni las posiciones originales.

**Con el motor anterior, los dibujos anclados siguen siendo un problema conocido sin resolver.** No se reproducen por completo las posiciones relativas a página, columna o párrafo, los desplazamientos y el ajuste de texto. Las imágenes pueden moverse, solaparse o recortarse; se reprodujo con un documento sintético y se comparó con Word. La exportación automática se detiene cuando detecta riesgo de recorte, pero la detección es heurística y no cubre todos los problemas. La impresión también puede mover o recortar contenido y no repara la representación. Ninguna salida garantiza una copia idéntica al original. Compara los resultados importantes con su fuente; que coincida el número de páginas no demuestra fidelidad.

Consulta las [limitaciones conocidas](LIMITACIONES.md) para los límites técnicos y las características no admitidas.

## Dependencias

Las dependencias incluidas son LibreOffice 24.8 compilado a WebAssembly (`@matbee/libreoffice-converter` 2.7.2, MPL-2.0), docx-preview 0.4.1, html2canvas 1.4.1, jsPDF 4.2.1, JSZip 3.10.2, PDF.js 6.5.438 y pdf-lib 1.17.1. Consulta las [bibliotecas y sus avisos de licencia](lib/README.md) y los [avisos y el código fuente de LibreOffice](lib/libreoffice-notices/README.md). El motor LibreOffice (unos 240 MB) no se versiona: `node tools/fetch-libreoffice.mjs` lo descarga del registro npm, comprueba sus hashes y aplica dos parches documentados. Familjen Grotesk, Poppins y los iconos Material Symbols son locales e incluyen sus licencias; consulta los [recursos visuales](assets/README.md).

La ejecución incluye un derivado reproducible de JSZip que rechaza callbacks de texto con un `TypeError` y conserva los callbacks de función. La distribución original queda fuera del paquete de ejecución. El [script del parche](tools/patch-jszip.mjs) verifica los hashes SHA-256 del original y del derivado contra [INTEGRITY.json](lib/INTEGRITY.json); el [script de restauración](tools/restore-vendor.ps1) obtiene la fuente fijada y aplica el parche.

## Para colaboradores: instalación manual

> Si solo quieres usar PDedalo, [instálalo desde Chrome Web Store](https://chromewebstore.google.com/detail/fdgpgnndlkkhkehokopdeaflejkdhai). Esta sección es para quien quiera modificar el código o probar cambios.

Los scripts de empaquetado requieren Node.js, pero cargar una carpeta ya preparada no lo necesita. Desde la raíz del proyecto:

```powershell
node tools/build-extension.mjs distribution
```

Usa la carpeta de salida que imprime el comando. Abre `chrome://extensions`, activa **Modo de desarrollador**, elige **Cargar descomprimida** y selecciona la carpeta generada que contiene `manifest.json`. Tras actualizar sus archivos, recarga la extensión y vuelve a abrir sus vistas. Desactiva la versión de la tienda mientras pruebas para no tener dos instalaciones activas.

Para un ZIP separado **PDedalo Beta** para probadores, usa `node tools/build-beta.mjs`. Consulta la [guía de instalación y actualización](tools/beta-guide.md) y la [lista para probadores](tools/beta-checklist.md). Para reproducir JSZip, usa `node tools/patch-jszip.mjs <dist/jszip.js-original> <archivo-de-salida>`.

El [índice de pruebas](docs/testing/README.md) enlaza los procedimientos actuales, los comandos reales y las evidencias históricas. La [revisión para publicación](docs/testing/publication-review.md) recoge los hallazgos de privacidad del repositorio.

## Licencia

El código de PDedalo está disponible bajo la [PolyForm Noncommercial License 1.0.0](LICENSE.md). Puedes usarlo, estudiarlo, modificarlo y compartirlo con cualquier fin no comercial. No se permite venderlo ni usarlo comercialmente. Las bibliotecas de `lib/` y las fuentes de `assets/` conservan sus propias licencias.
