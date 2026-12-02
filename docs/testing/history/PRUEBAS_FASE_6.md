# Fase 6 · PDedalo Beta

## Verificado en esta revisión

| Caso | Resultado |
| --- | --- |
| Pruebas existentes | **Aprobado.** `node --test` pasó las 25 pruebas. `node tools/verify.mjs` comprobó integridad, licencias, sintaxis y referencias locales. |
| Conversión individual en Chrome visible | **Aprobado.** La acción del icono se disparó por DevTools. Con un evento automatizado para el selector o para la suelta, el DOCX llegó a la vista previa sin repetir la selección. Se descargaron PDF en Gratis y Pro. La acción directa de conversión también generó el PDF. |
| Selección y panel de planes | **Aprobado.** Dos DOCX agregados por separado se conservaron. En Gratis apareció el aviso, se deshabilitó la conversión y quitar un archivo volvió a habilitarla. El panel permaneció cerrado hasta pulsar **Ver Pro**, tanto al iniciar como al abrir la vista previa. |
| Activación y lote | **Aprobado con proveedor simulado.** Activar desde una selección múltiple conservó el orden y habilitó **Convertir 2 archivos**. La vista de lote recibió ambos DOCX y el ZIP incluyó los dos PDF esperados. Al desactivar, la URL directa del lote volvió a quedar bloqueada. |
| Lote e interfaz | **Aprobado.** En las pruebas de Chrome `--batch` y `--pro` se verificaron cancelación, reinicio, límites, ZIP en modo Offline, navegación con teclado y contraste de las combinaciones evaluadas en ambos temas. También se invocó la función de impresión con el diálogo simulado. |
| Instalación desde el ZIP | **Aprobado.** Se comprobó el CRC y se cargó en un perfil limpio de Chrome la extensión extraída del ZIP final, con el proveedor incluido en la distribución. La beta arrancó en Gratis, abrió el panel a petición, mostró un checkout configurado y generó un PDF. La activación con una clave del proveedor queda pendiente. |

El popup entrega los archivos en orden, uno por mensaje. Los datos se mantienen en memoria hasta reclamarlos o hasta que pasan 25 segundos sin actividad en la entrega. Las páginas de conversión y lote conservan la validación del DOCX, los avisos de recorte y las comprobaciones de acceso Pro. La configuración de Test mode se incorpora al generador de la distribución usando los IDs de tienda y producto y el enlace de checkout. El ZIP excluye `license.local.json` y las claves de activación se entregan por separado.

## Regresión de navegación al activar Pro

En Chrome con un proveedor simulado, activar desde el menú del popup volvió al menú con **Pro activo**. Activar desde **Unir PDF** conservó A y B en el orden elegido, permitió agregar C y generó la unión. Se abrió **Imágenes a PDF** desde el menú, se exportaron tres imágenes y se volvió al menú tanto desde la vista integrada como desde la pestaña propia. Al desactivar desde otra pestaña, Unir conservó sus archivos y deshabilitó la exportación por encima del límite de Gratis.

También se activó Pro con dos DOCX seleccionados en la pestaña completa. El lote quedó disponible y se abrió al pulsar **Convertir en lotes**. Se comprobó **Volver al menú** desde DOCX, el lote y las cinco herramientas PDF, en la misma pestaña. La desactivación bloqueó un lote abierto en otra pestaña. Pasaron las 28 pruebas automáticas, la prueba del popup y la comprobación en Chrome del teclado y la invocación de impresión con diálogo simulado.

El usuario confirmó en Chrome que probó la corrección de la navegación al activar Pro y aprobó ese paso. Esta confirmación se refiere a la navegación de activación, sin atribuirle comprobaciones adicionales.

## Identidad visual y metadatos

Se comprobó el popup real mediante la acción de la barra de Chrome por DevTools. En Gratis y Pro simulado, en ambos temas, **PDedalo** ocupó una sola línea y el título y la cabecera no desbordaron el ancho. Se recargó el popup en Offline y se verificaron las fuentes realmente usadas por Chrome con `CSS.getPlatformFontsForNode`, además de las familias y pesos calculados.

La ficha de `chrome://extensions` mostró **PDedalo**, la descripción de las seis herramientas y un icono local cargado. El paquete beta usa **PDedalo Beta** también en `action.default_title`. Las pruebas de empaquetado comprobaron los cuatro tamaños PNG, las fuentes WOFF2 y sus licencias. Se inspeccionaron visualmente los iconos de 16 y 32 px.

Las 28 pruebas automáticas y la verificación de integridad pasaron con los cambios de identidad. También pasaron el recorrido de las seis herramientas en Chrome y la comprobación de contraste, foco e invocación de impresión con diálogo simulado.

La inspección del menú nativo de extensiones quedó pendiente porque la herramienta de control de Windows no pudo identificar la URL de la ventana con suficiente seguridad. En tu Chrome, abre ese menú y confirma que el icono naranja y **PDedalo** o **PDedalo Beta** corresponden a la copia instalada.

## Revisión manual de la beta

1. Sigue la [guía incluida en el ZIP](../../../tools/beta-guide.md). Pulsa el icono de la barra, elige un DOCX con el selector nativo y arrastra otro desde el Explorador. Deben aparecer ambos nombres y tamaños. Quita uno, pulsa **Abrir conversión en una pestaña nueva** y guarda un PDF desde el diálogo nativo de Chrome.
2. Para verificar la activación con el proveedor en una instalación nueva del ZIP, usa una clave de Lemon Squeezy emitida en Test mode para el producto configurado. Se entrega por separado.

Para repetir las pruebas automatizadas, ejecuta `node tools/check-popup.mjs` con el proveedor simulado. Si defines `PDEDALO_BETA_ZIP` con la ruta al archivo generado por `node tools/build-beta.mjs`, el mismo script comprueba la instalación y el modo Gratis usando el paquete real.
