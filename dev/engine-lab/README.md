# Laboratorio del motor LibreOffice

Prueba de viabilidad de LibreOffice compilado a WebAssembly dentro de una extensión MV3. No forma parte del paquete: `tools/build-extension.mjs` solo copia los archivos de su lista. Los resultados están en [docs/testing/motor-libreoffice.md](../../docs/testing/motor-libreoffice.md).

## Preparación

El motor no se versiona; ocupa unos 240 MB. Descarga `@matbee/libreoffice-converter@2.7.2` (MPL-2.0) en una carpeta aparte, sin scripts de instalación:

```powershell
npm pack @matbee/libreoffice-converter@2.7.2 --pack-destination <carpeta>
```

Extrae el `.tgz` y deja su contenido en `<carpeta>/node_modules/@matbee/libreoffice-converter`. Para `convert.mjs` (Node) instala también `zod@4` en `<carpeta>` con `--ignore-scripts`.

## Uso

```powershell
node dev/engine-lab/tools/prepare.mjs <carpeta>/node_modules/@matbee/libreoffice-converter
node dev/engine-lab/tools/browser.mjs .build/engine-lab/ext .build/engine-lab/browser tests/fixtures/17-dibujos-anclados-sintetico.docx
node dev/engine-lab/tools/analyze.mjs .build/engine-lab/browser/17-dibujos-anclados-sintetico.pdf
```

`browser.mjs` abre Chrome sin red (`--host-resolver-rules=MAP * ~NOTFOUND`), carga la extensión de laboratorio y convierte cada DOCX en la página sandbox. Variables: `LAB_NORMALIZE=1` aplica `js/docx-normalize.js`; `LAB_PAGEREFS=1` rellena los números de página del índice con `js/docx-pagerefs.js` (dos conversiones) y `LAB_KEEP=1` guarda el DOCX resultante; `LAB_WAIT` y `LAB_CONVERT` fijan los tiempos máximos en ms. La extensión del laboratorio usa el paquete sin parches (4 hilos), que puede bloquearse al exportar documentos con muchas imágenes; la extensión real usa `lib/libreoffice`. `analyze.mjs` lista páginas, tamaños, caracteres de texto y la posición de cada imagen en puntos, con origen arriba a la izquierda. `convert.mjs` hace la misma conversión en Node (`LO_PKG=<carpeta del paquete>`).

## Por qué una página sandbox

La compilación usa Embind, que genera funciones con `new Function`. MV3 prohíbe `unsafe-eval` en las páginas de la extensión, pero lo admite en las páginas declaradas en `sandbox`, sin acceso a las API de Chrome. Allí `crossOriginIsolated` es verdadero y existe `SharedArrayBuffer`. Un worker no se puede crear desde una URL de la extensión en ese origen; [worker-shim.js](extension/worker-shim.js) lo envuelve en un blob que importa el script original y repite el ajuste para los hilos que crea.
