# Procedimiento manual de herramientas PDF

Guía vigente; no registra resultados nuevos. Usa la beta instalada según [la guía](../../tools/beta-guide.md). Los archivos siguientes existen en [tests/fixtures/](../../tests/fixtures/); la beta incluye copias en `Ejemplos/PDF` y `Ejemplos/Imagenes`.

| Herramienta | Archivo y acción | Resultado esperado |
| --- | --- | --- |
| Organizar páginas | `paginas-sintetico.pdf`: mover con Subir/Bajar usando Tab y Enter, girar, eliminar y Deshacer; alterar el orden y restaurarlo | Deshacer recupera el borrado; restaurar reordena solo las páginas presentes y conserva giros; no se elimina la última página |
| Extraer páginas | Mismo PDF: seleccionar `2–4, 7`, después probar un rango inválido | Cuatro páginas exportadas en el orden visible; miniaturas y rango sincronizados; inválido impide exportar |
| Numerar páginas | Mismo PDF: iniciar en 5 y probar izquierda, centro y derecha; incluir páginas horizontales y giradas | Números al pie visible, en la posición elegida, también en la copia |
| Unir PDF | `A-sintetico.pdf` y `B-sintetico.pdf`: intercambiar el orden. Agregar `C-sintetico.pdf` y reordenar de nuevo. | La copia conserva el orden visible y el total de páginas. |
| Imágenes a PDF | `imagen-1-sintetico.png`, `imagen-2-sintetico.jpg` y `imagen-3-sintetico.png`: cargar y reordenar. | Cada imagen ocupa una página, conserva sus proporciones y se ve completa. |

Abre cada copia exportada en Chrome y revisa páginas, texto cuando corresponda, orden, giros y contenido. Conserva el original. Recorre las seis herramientas desde una sola pestaña y comprueba ambos temas, foco visible y acceso desde el popup. Organizar, Extraer y Numerar deben conservar el PDF y los cambios compatibles.

Repite el recorrido sin conexión. Para Unir PDF e Imágenes a PDF, comprueba que la selección admita hasta 20 archivos y rechace el siguiente. Abre una pestaña nueva desde una selección y confirma que conserva el orden. Para informar un fallo, usa archivos sintéticos e indica versión, pasos, resultado esperado y observado. Consulta el [índice](README.md) para el alcance de la automatización.
