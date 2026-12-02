# Popup compacto e Imágenes a PDF

> **Registro histórico.** Las referencias a Gratis, Pro y licencias corresponden a la versión probada entonces. Hoy las seis herramientas son gratuitas y no existen licencias.

Revisión local del 22 de noviembre de 2026. No se publicó ni se hizo commit de estos cambios. Se conservaron como base los cambios locales previos de paginación, protección contra recortes, conversión DOCX en el popup y eliminación de barras anidadas.

## Limpieza previa de `.build/`

Se consultaron los registros históricos de beta e identidad y se inspeccionaron las rutas de extensión de los perfiles de Chrome. No se eligieron copias solo por fecha ni se ejecutaron pruebas para decidir la limpieza.

Se conservaron:

- `.build/release-0.2.0-24ba87d/`: beta 0.2.0 generada desde el commit `24ba87d`, con registro de extracción y verificación en Chrome limpio.
- `.build/identity-16f1167/`: beta anterior funcional de identidad, asociada al commit `16f1167` y su revisión registrada.
- `.build/pdedalo-web-store-MBryyw/Extraido`: instalación del perfil principal de Chrome; su ID coincide con la ficha habilitada observada en `chrome://extensions`.
- `.build/pdedalo-distribution-TyXPs2`: instalación registrada en el segundo perfil de Chrome.
- Los ZIP, las carpetas `Extraido` restantes, las capturas, las muestras, los archivos fuente archivados y los respaldos. No se tocaron documentos originales ni `license.local.json`.

Se eliminaron únicamente estas siete compilaciones intermedias duplicadas:

| Carpeta bajo `.build/` | Copia conservada |
| --- | --- |
| `pdedalo-web-store-MBryyw/pdedalo-distribution-LX345E` | `pdedalo-web-store-MBryyw/Extraido` |
| `pdedalo-web-store-nrB5kh/pdedalo-distribution-2zPkhb` | `pdedalo-web-store-nrB5kh/Extraido` |
| `pdedalo-web-store-OU1E8j/pdedalo-distribution-IrlMeP` | `pdedalo-web-store-OU1E8j/Extraido` |
| `pdedalo-web-store-SXv6RB/pdedalo-distribution-ZekUot` | `pdedalo-web-store-SXv6RB/Extraido` |
| `pdedalo-web-store-tn3lnq/pdedalo-distribution-ZaM1uo` | `pdedalo-web-store-tn3lnq/Extraido` |
| `pdedalo-web-store-u4jA5j/pdedalo-distribution-UZYtEl` | `pdedalo-web-store-u4jA5j/Extraido` |
| `pdedalo-web-store-znMbNp/pdedalo-distribution-kgDQgr` | `pdedalo-web-store-znMbNp/Extraido` |

Cada archivo de ejecución se comparó byte por byte con la copia conservada; el único archivo adicional permitido fue `assets/README.md`, documentación generada desde el repositorio. Se verificaron las rutas absolutas dentro de `.build/` antes de borrar. Espacio liberado: **34 170 906 bytes, unos 32,6 MiB**. Las carpetas que contienen versiones distintas se conservaron.

## Implementación

El popup tiene 400 px de ancho, cabecera reducida, zona de carga de 124 px y altura según el contenido visible. Se retiraron el mínimo de 540 px del contenedor y el máximo fijo del body; el pie tiene 14 px de margen inferior. Chrome limita el alto nativo cuando crece el contenido, y el documento completo gestiona el desplazamiento vertical, sin contenedores internos desplazables. No se usan escala global, zoom ni overflow hidden para ocultar espacio o controles. Las reglas nuevas quedan limitadas al popup y sus controles.

El iframe invisible del motor queda fuera del flujo y del área desplazable en coordenadas negativas. Conserva su viewport de 1280 × 800 px; no se estrecha el papel al ancho del popup. DOCX e Imágenes comparten la estructura visual de regreso al menú, título, carga, estado, acción y enlace explícito de pestaña. Las pestañas completas no se modifican.

Imágenes a PDF utiliza directamente `compose-ui.js` y `pdf-compose.js` dentro del popup, sin otro iframe visible: Gratis admite una imagen y Pro varias, con Subir/Bajar y arrastre. Validación y generación vuelven a consultar la licencia. El enlace explícito de pestaña usa la entrega temporal existente, conservando archivos y orden; el receptor revalida archivos y plan. Organizar y Extraer conservan sus editores en pestañas.

El aviso es «Mantén esta ventana abierta hasta descargar». Cerrar el popup interrumpe el trabajo y descarta la selección en memoria. La descarga DOCX y su motor de paginación siguen dentro del popup. No cambian las dependencias, los permisos ni la CSP.

## Verificación

- `node --test`: **28 aprobadas**. `node tools/verify.mjs`: integridad, licencias, sintaxis y referencias locales **aprobadas**.
- `PDEDALO_POPUP_SIZING_ONLY=1 node tools/check-popup.mjs`: **aprobado en el popup real de Chrome**, abierto mediante la acción de la barra por DevTools, en un perfil temporal. Se recorrió menú → DOCX → menú → Imágenes → menú en claro y oscuro, en Gratis y Pro simulado, sin archivos, con ocho DOCX y con una imagen. Los archivos y los resultados de conversión ocultos no reservaron altura al volver al menú.
- Medidas CSS en el entorno probado: menú **346 px**, DOCX vacío **432 px**, Imágenes vacío **498 px**. Tras las vistas largas el menú volvió a **346 px**. La lista larga DOCX midió 1307 px de contenido y Chrome limitó la ventanita a 590 px, con un único desplazamiento principal. El espacio después del pie permaneció entre 12 y 16 px, sin desbordamiento horizontal ni barras anidadas; PDedalo mantuvo una sola línea. Se revisaron las capturas de ambos temas.
- Se convirtió y descargó un DOCX y una imagen por recorrido; los PDF descargados se reabrieron con pdf-lib para comprobar su estructura y una página. Convertir DOCX no abrió pestañas. El iframe y su ventana interna conservaron **1280 × 800 px** en todas las medidas.
- Las pruebas de redimensionado también comprueban que las secciones con `hidden` no tengan rectángulos de distribución. No se cambiaron límites Gratis/Pro, impresión, paginación ni reglas de recorte.
- Se regeneró `.build/pdedalo-web-store-XnUTwV/PDedalo 0.2.0 - Chrome Web Store.zip` y se repitió el mismo recorrido con su carpeta `Extraido`, en un perfil limpio y con las respuestas HTTP de licencia interceptadas y simuladas. **Aprobado.** No se cambió el proveedor incluido en el paquete ni se envió una clave real. El empaquetador comprobó CRC, extracción, referencias, licencias y hashes de sus 73 archivos.

En la primera comprobación del paquete, el contador de targets confundió los elementos internos transitorios de la barra de direcciones con pestañas. Se corrigió el verificador para contar páginas reales y excluir el popup. La repetición pasó sin nuevas pestañas de conversión; no se cambió el código de conversión por este falso positivo.

Para repetir la revisión automatizada desde PowerShell, define `$env:PDEDALO_POPUP_SIZING_ONLY = '1'`, ejecuta `node tools/check-popup.mjs` y después elimina la variable con `Remove-Item Env:PDEDALO_POPUP_SIZING_ONLY`. `PDEDALO_SCREENSHOTS` permite guardar las capturas en una carpeta existente. El proveedor simulado se usa solo en perfiles temporales; no se utiliza una clave del usuario.

Pendiente manual: confirmar en la instalación habitual y con la escala de pantalla del usuario que el margen del pie y la reducción se ven igual. No se volvió a activar una clave real de Lemon Squeezy. En esta revisión no se operó la barra nativa con el ratón: la acción del icono se disparó por DevTools y los archivos se seleccionaron mediante eventos automatizados.

## Carga progresiva y tarjetas compactas

Se mantiene la zona inicial de 124 px solo mientras la selección está vacía. Con uno o más archivos válidos, el mismo botón se convierte en una franja de 38 px con «+ Añadir archivos». No se sustituye el botón ni sus manejadores: conserva el foco y el acceso por clic, teclado y suelta. Al quitar el último archivo reaparece la zona inicial. Se conservan los límites, la acumulación y los controles de orden existentes.

Las tarjetas del popup ajustan los nombres a varias líneas y muestran tamaño y un botón Quitar de ancho propio. En DOCX se corrigió la prioridad CSS frente a las reglas generales de cola; en Imágenes las miniaturas, el nombre y las acciones ocupan columnas. Subir/Bajar y Quitar siguen visibles y usan botones compactos, sin ocupar toda la fila. Estos estilos solo afectan al popup.

Verificado mediante ejecución el 22 de noviembre de 2026:

- **28 pruebas automáticas e integridad aprobadas**. No se modificaron el motor ni la paginación.
- **Aprobado en Chrome real por DevTools**, Gratis y Pro simulado, claro y oscuro: zona inicial → franja → añadir sucesivamente → quitar todos → zona inicial; selector invocado por clic y Enter. Los diálogos de selección se interceptaron para la automatización; no se operó el selector del sistema.
- **Aprobado:** nueve DOCX añadidos en dos acciones, incluida una suelta sobre la franja; nombre largo en varias líneas y Quitar menor que la mitad de la tarjeta. Una imagen de nombre largo verificó también el ajuste de línea y el tamaño de Quitar.
- **Aprobado:** una primera imagen por selector y una segunda suelta sobre el texto de la franja. Gratis rechazó la adicional conservando la primera. Pro conservó tres imágenes, permitió moverlas con Enter y trasladarlas sin perder el orden. Los PDF se reabrieron y se comprobaron orden, proporciones y esquinas en el recorrido de composición Offline.
- **Aprobado:** altura automática y regreso al menú, sin desplazamientos internos ni huecos por controles ocultos. En la copia comprobada, el menú conservó 346 px; DOCX convertido con un archivo midió 516 px y la imagen de nombre largo aproximadamente 528 px de contenido. El margen posterior al pie siguió entre 12 y 16 px y el viewport DOCX en 1280 × 800 px.
- **Paquete actualizado:** `.build/pdedalo-web-store-8NyvDh/PDedalo 0.2.0 - Chrome Web Store.zip`, carpeta de carga `.build/pdedalo-web-store-8NyvDh/Extraido`. El recorrido de altura, clic, teclado, nombres largos, restauración y conversiones pasó sobre esta copia en un perfil limpio con respuestas de licencia simuladas. ZIP verificado por el empaquetador, 73 archivos. No se publicó ni se cambió el proveedor real incluido.

Pendiente de confirmación manual: probar la nueva franja con archivos del Explorador y la clave Test mode propia en la instalación habitual. No se atribuyen estas comprobaciones al usuario.
