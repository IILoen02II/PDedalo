# Procedimiento manual de herramientas PDF

Guía vigente; no registra resultados nuevos. Usa la beta instalada según [la guía](../../tools/beta-guide.md). Los archivos siguientes existen en [tests/fixtures/](../../tests/fixtures/); la beta incluye copias en `Ejemplos/PDF` y `Ejemplos/Imagenes`.

| Herramienta | Archivo y acción | Resultado esperado |
| --- | --- | --- |
| Organizar páginas | `paginas-sintetico.pdf`: mover con Subir/Bajar usando Tab y Enter, girar, eliminar y Deshacer; alterar el orden y restaurarlo | Deshacer recupera el borrado; restaurar reordena solo las páginas presentes y conserva giros; no se elimina la última página |
| Extraer páginas | Mismo PDF: seleccionar `2–4, 7`, después probar un rango inválido | Cuatro páginas exportadas en el orden visible; miniaturas y rango sincronizados; inválido impide exportar |
| Numerar páginas | Mismo PDF: iniciar en 5 y probar izquierda, centro y derecha; incluir páginas horizontales y giradas | Números al pie visible, en la posición elegida, también en la copia |
| Unir PDF | `A-sintetico.pdf` y `B-sintetico.pdf`: intercambiar el orden. Agregar `C-sintetico.pdf` y reordenar de nuevo. | La copia conserva el orden visible y el total de páginas. |
| Imágenes a PDF | `imagen-1-sintetico.png`, `imagen-2-sintetico.jpg` y `imagen-3-sintetico.png`: cargar y reordenar. | Cada imagen ocupa una página, conserva sus proporciones y se ve completa. |

Abre cada copia exportada en Chrome y revisa páginas, texto cuando corresponda, orden, giros y contenido. Conserva el original. Recorre las once herramientas desde una sola pestaña y comprueba ambos temas, foco visible y acceso desde el popup. Organizar, Extraer y Numerar deben conservar el PDF y los cambios compatibles.

Repite el recorrido sin conexión. Para Unir PDF e Imágenes a PDF, comprueba que la selección admita hasta 20 archivos y rechace el siguiente. Abre una pestaña nueva desde una selección y confirma que conserva el orden. Para informar un fallo, usa archivos sintéticos e indica versión, pasos, resultado esperado y observado. Consulta el [índice](README.md) para el alcance de la automatización.

## Dividir, PDF a imágenes, marca de agua, superposición y firma visual

Comprobación automática: `$env:PDEDALO_APPLY_ONLY=1; node tools/check-popup.mjs` (Chrome real, sin conexión, PDF sintéticos). Casos manuales con tus propios PDF de prueba, nunca con documentos privados en el repositorio:

| Herramienta | Qué comprobar |
|---|---|
| Dividir | `1–3, 4–7, 8` crea tres archivos en un ZIP; «cada N» y «una página por archivo» suman las páginas originales; una página girada conserva el giro; el texto de una página enlazada pero excluida no aparece al seleccionarlo en el resultado. |
| PDF a imágenes | PNG y JPG a 96, 150 y 300 ppp; el tamaño en píxeles coincide con el resumen; un PDF escaneado con JPEG 2000/JBIG2 muestra el aviso y no convierte; Cancelar no descarga nada. |
| Marca de agua | Texto con tildes y «€»; un emoji se rechaza antes de guardar; esquina y centro en páginas giradas y recortadas; rango `2–3` solo marca esas páginas; imagen PNG con transparencia. |
| Superposición | Membrete de una página repetido en todas; sin repetir, páginas en pareja; «Debajo» con un original transparente y con uno opaco (no se ve); segundo PDF con otra orientación o giro. |
| Firma visual | Dibujar con ratón y con dedo/lápiz; cargar PNG; mover con el ratón y con flechas (Mayús = más); firma en una página girada 90°/180°/270°; el aviso «no es una firma digital» es visible; claro y oscuro. |
