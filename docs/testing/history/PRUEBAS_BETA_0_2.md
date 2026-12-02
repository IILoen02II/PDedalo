# Revisión de PDedalo Beta 0.2.0

Fecha: 21 de noviembre de 2026. Última beta prevista para revisión con amigos. La publicación en Chrome Web Store espera sus comentarios.

## Verificado mediante ejecución

| Comprobación | Resultado y alcance |
| --- | --- |
| Pruebas existentes | **Aprobado.** `node --test`: 28 aprobadas, ninguna fallida. Incluyen validación, cancelación, límites, JSZip sin generación dinámica, licencia simulada y operaciones de páginas. |
| Integridad | **Aprobado.** `node tools/verify.mjs`: hashes y licencias de siete distribuciones, sintaxis, referencias locales y búsqueda de llamadas directas a generación dinámica. |
| Chrome visible, perfil temporal | **Aprobado.** `node tools/check-popup.mjs`: acción real del popup disparada por DevTools; selector/suelta automatizados, DOCX individual Gratis y Pro, selección acumulada, retirada y ZIP de dos PDF. |
| Seis herramientas y navegación | **Aprobado.** Mismo recorrido: seis herramientas sin aumentar las pestañas con clic normal; menú persistente, herramienta activa y conservación de PDF, orden, giros, extracción y numeración; Atrás/Adelante y accesos del popup. |
| Editor y exportaciones Offline | **Aprobado.** Miniaturas, teclado, borrado y deshacer. Copias reabiertas para comprobar orden y giro; extracción `2–4, 7` y numeración desde 5. Unir e Imágenes: orden, transferencia, límites Gratis/Pro, proporciones y esquinas completas. |
| Accesibilidad e impresión | **Aprobado dentro del alcance automatizado.** `node tools/check-pagination.mjs --pro`: teclado, contraste en claro/oscuro, PDF individual e invocación de impresión con diálogo simulado. No equivale a guardar desde el diálogo nativo. |
| Pro | **Aprobado con proveedor simulado.** Activación conserva pantalla y selección, habilita lote/unión/imágenes, desactivación aplica límites en pestañas abiertas. Las pruebas de licencia cubren revocación, producto incorrecto, cupos y gracia Offline. No son transacciones con Lemon Squeezy. |
| Configuración de proveedor real | **Aprobado para configuración.** El checkout configurado respondió con `test_mode: true` en su HTML decodificado. No se compró ni se activó una clave durante esta revisión. Los IDs públicos de tienda/producto y el checkout van en la distribución; `license.local.json` queda fuera. |
| ZIP en perfil limpio | **Aprobado.** `PDEDALO_BETA_ZIP=… node tools/check-popup.mjs`: comprobación CRC, extracción, carga en Chrome nuevo, arranque Gratis, checkout configurado, vista previa y PDF. Este recorrido conserva el proveedor real del paquete y no lo sustituye por el simulado. |
| Cabecera del README | **Aprobada la conservación.** Firma PNG, dimensiones 2172 × 724, canal alfa y SHA-256 idéntico al adjunto. Ruta relativa compartida y texto alternativo PDedalo. Inspección visual: las letras blancas son legibles sobre oscuro y tienen poco contraste sobre blanco. No se alteró la imagen. |

## Empaquetado revisado

`tools/build-beta.mjs` usa la lista de recursos permitidos de distribución, exige configuración de licencia y añade el nombre **PDedalo Beta**, versión **0.2.0 Beta**. El ZIP incluye **GUIA.md**, **PRUEBAS.md**, la carpeta **PDedalo Beta** con `manifest.json` en su raíz y **Ejemplos** con dos DOCX, cuatro PDF, dos PNG y un JPG sintéticos. Incluye los iconos de cuatro tamaños, las fuentes locales, sus licencias, PDF.js y su distribución asociada, las bibliotecas fijadas y JSZip derivado. No incluye documentos de prueba dentro de la extensión ni modo de desarrollo para eludir licencias.

La comprobación del ZIP valida CRC, nombres y cantidades de ejemplos y exclusión de configuraciones locales, claves, credenciales y archivos del repositorio. El ZIP y las carpetas generadas permanecen en `.build/`, fuera de Git. La guía permite instalar sin Node, Git ni terminal; explica actualizar en la misma ruta, evitar dos betas activas y desactivar antes de cambiar de instalación para no consumir otro cupo.

## Pendiente de los probadores

| Caso | Acción y resultado esperado |
| --- | --- |
| Clave real de Test mode en el ZIP nuevo | Activar la clave entregada por separado, probar lote de dos DOCX, unir tres PDF e imágenes múltiples; desactivar y comprobar los límites Gratis en las pestañas abiertas. Existe evidencia previa del usuario con Lemon Squeezy, pero no se atribuye a esta instalación nueva. |
| Controles nativos y actualización | Seguir GUIA.md desde una beta anterior, comprobar que solo queda una activa, elegir/arrastrar desde el Explorador y guardar mediante el diálogo de impresión. Revisar el menú nativo de extensiones, los dos temas y el aviso al abandonar trabajo sin exportar. La automatización utiliza DevTools y eventos de archivo sintéticos. |
| Fidelidad y documentos propios | Seguir PRUEBAS.md. Comparar páginas y márgenes DOCX con el original y revisar las copias exportadas antes de usarlas. Se conservan las limitaciones de paginación y fuentes de LIMITACIONES.md. No enviar documentos personales ni claves al reportar fallos. |

La imagen transparente del README tiene una limitación conocida de contraste en el tema claro de GitHub. Se avisó antes de realizar cualquier retoque y se conservó el original. No afecta a los iconos ni a la interfaz de la extensión.

Trabajo asistido por IA: revisión de cambios acumulados de navegación, documentación bilingüe, versión y scripts de empaquetado, ejecución de pruebas y preparación del paquete. No se atribuyen al usuario las pruebas automatizadas ni se da por verificada una activación real nueva.
