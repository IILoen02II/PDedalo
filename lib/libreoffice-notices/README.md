# Motor LibreOffice: avisos y código fuente

PDedalo incluye LibreOffice compilado a WebAssembly para convertir DOCX a PDF dentro del navegador. Se ejecuta solo en la página sandbox `lo/sandbox.html`, sin red ni API de Chrome.

| Componente | Versión | Licencia | Código fuente |
|---|---|---|---|
| LibreOffice (núcleo, fuentes y bibliotecas incluidas en la compilación) | 24.8.8, commit `d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1` | MPL-2.0 y las licencias de cada componente, listadas en `LibreOffice-24.8-LICENSE.xml` | https://git.libreoffice.org/core (espejo: https://github.com/LibreOffice/core/tree/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1) |
| `@matbee/libreoffice-converter` (compilación WebAssembly y envoltorio JavaScript) | 2.7.2 | MPL-2.0 | https://github.com/matbeedotcom/libreoffice-document-converter |

- `MPL-2.0.txt`: texto de la Mozilla Public License 2.0, de https://www.mozilla.org/media/MPL/2.0/index.txt.
- `LibreOffice-24.8-LICENSE.xml`: aviso de licencias de LibreOffice (`readlicense_oo/license/license.xml` del mismo commit). Incluye los términos de las fuentes integradas (Liberation, Carlito, Caladea, DejaVu, Noto, Linux Libertine G, Gentium, Amiri, Culmus y otras) y de las bibliotecas de terceros.

## Archivos y cambios

Los archivos de `lib/libreoffice/` salen del tarball npm fijado en `lib/INTEGRITY.json` (sección `libreoffice`, con el SHA-256 del tarball, de cada original y de cada derivado). `node tools/fetch-libreoffice.mjs` los reconstruye. Se modifican dos archivos MPL-2.0 del paquete; cada cambio es una sola sustitución de texto:

1. `soffice.js`: `var pthreadPoolSize=4;` pasa a `var pthreadPoolSize=32;`. Con pocos hilos reservados, LibreOffice pide un hilo nuevo mientras el hilo principal espera y el motor se bloquea: con 4, la exportación a PDF de documentos con imágenes; con 16, el arranque en ≈ 1 de cada 10 intentos.
2. `browser.worker.global.js`: `SAL_LOG="+ALL"` pasa a `SAL_LOG="-WARN"`. Silencia el registro interno de LibreOffice, que el paquete deja activado por completo.

Esos dos archivos, en su forma modificada, se distribuyen dentro de la extensión y por tanto su código fuente está disponible en el propio paquete; el resto se distribuye sin cambios.
