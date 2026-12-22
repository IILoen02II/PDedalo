# Bibliotecas locales

Los bundles son copias sin modificar, salvo el derivado de JSZip con el parche autorizado de fase 1. El navegador carga los archivos locales de la extensión.

`INTEGRITY.json` fija versión, URL del tarball npm, nombre del archivo dentro del paquete y SHA-256 de la copia instalada. Los `package.json` y README de cada paquete se conservan como metadatos originales, no como instrucciones de instalación. No debe ejecutarse `npm install` dentro de estas carpetas.

| Directorio | Original | Licencia local |
|---|---|---|
| docx-preview | 0.4.1 / dist/docx-preview.js | docx-preview/LICENSE (Apache-2.0) |
| html2canvas | 1.4.1 / dist/html2canvas.js | html2canvas/LICENSE (MIT) |
| jspdf | 4.2.1 / dist/jspdf.umd.js | jspdf/LICENSE (MIT) |
| jszip | 3.10.2 / dist/jszip.js | jszip/LICENSE.markdown (se elige MIT de la doble licencia MIT/GPL-3.0) |
| pdf-lib | 1.17.1 / dist/pdf-lib.min.js | pdf-lib/LICENSE.md (MIT) |
| pdfjs | 6.5.438 / build/pdf.min.mjs y build/pdf.worker.min.mjs | pdfjs/LICENSE (Apache-2.0) |
| libreoffice (fuera de Git) | @matbee/libreoffice-converter 2.7.2 / wasm/ y dist/browser*.js | libreoffice-notices/ (MPL-2.0 y licencias de LibreOffice 24.8) |

El motor LibreOffice ocupa unos 240 MB y `soffice.wasm` supera el límite de archivo de GitHub, así que no se versiona. `node tools/fetch-libreoffice.mjs [paquete.tgz]` lo reconstruye en `libreoffice/`: comprueba el SHA-256 del tarball y de cada original, aplica dos parches de una sustitución (16 hilos reservados y registro interno silenciado) y comprueba el SHA-256 de cada derivado. La compilación de la extensión falla si falta o no coincide. Solo lo carga la página sandbox `lo/sandbox.html`, la única con `unsafe-eval` en su CSP (lo exige Embind). Detalles en [libreoffice-notices/README.md](libreoffice-notices/README.md).

El editor usa [PDF.js](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) para las miniaturas. Carga el módulo de análisis en la misma página y desactiva WebAssembly y XFA. No incluye el visor ni el sandbox de scripting de PDF.js. [pdf-lib](https://github.com/Hopding/pdf-lib/tree/v1.17.1) copia las páginas y escribe el PDF de salida.

Los bundles ya incorporan componentes transitivos y sus avisos originales (por ejemplo, pako y utilidades de streams en JSZip; helpers TypeScript en html2canvas; fflate, fast-png, utilidades y métricas de fuentes en jsPDF). No se añadió ninguna biblioteca independiente para esas funciones ni se activaron los módulos opcionales de jsPDF. Los avisos de licencia incrustados en las distribuciones se preservan completos.

Como complemento, `third-party-licenses/` incluye los textos MIT originales de [pako 1.0.11](https://github.com/nodeca/pako/blob/1.0.11/LICENSE), [setImmediate 1.0.5](https://github.com/YuzuJS/setImmediate/blob/1.0.5/LICENSE.txt), [fflate 0.8.2](https://github.com/101arrowz/fflate/blob/v0.8.2/LICENSE) y [fast-png 6.2.0](https://github.com/image-js/fast-png/blob/v6.2.0/LICENSE). Son textos de atribución, no nuevas dependencias ejecutables ni un inventario exhaustivo de cada módulo interno. Los términos de los componentes restantes permanecen junto a su código en los bundles.

Los source maps de desarrollo no se empaquetan; algunos bundles originales conservan su comentario sourceMappingURL relativo. Eso no carga código externo durante la conversión. Los mapas ausentes pueden producir avisos locales al abrir DevTools.

El original de JSZip se obtiene del tarball fijado y se extrae fuera de la carpeta de la extensión. Para reproducir el derivado, ejecuta `node tools/patch-jszip.mjs <dist/jszip.js original> <ruta de salida>` desde la raíz. El script verifica el SHA-256 del original antes de reemplazar la rama y el SHA-256 del resultado antes de escribir. `tools/restore-vendor.ps1` integra el mismo paso. Se conservan los avisos de licencia y `preview.html` carga solo el derivado.
