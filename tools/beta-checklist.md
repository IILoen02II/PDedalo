# Lista breve · PDedalo Beta 0.2.1

Todos los archivos de Ejemplos son sintéticos. Guarda las salidas como copias nuevas.

| Caso | Acción y resultado esperado |
| --- | --- |
| Instalación limpia | Carga **PDedalo Beta**, carpeta con `manifest.json`. Debe abrir con las seis herramientas disponibles y mostrar 0.2.1 en Chrome. |
| DOCX a PDF | Usa `Ejemplos/DOCX/01-simple-sintetico.docx`. Abre la vista previa, descarga el PDF y prueba impresión sin controles de la interfaz. El PDF descargado contiene páginas como imágenes. |
| Organizar páginas | Carga `Ejemplos/PDF/paginas-sintetico.pdf`. Mueve, gira, elimina y deshaz; restaura el orden de las páginas restantes. Abre la copia y comprueba los cambios. |
| Extraer páginas | En el mismo PDF elige `2–4, 7`: deben exportarse cuatro páginas en el orden visible. Un rango inválido debe impedir exportar. |
| Numerar páginas | Inicia en 5. Prueba izquierda, centro y derecha; revisa verticales, horizontales y giradas en la copia. |
| Unir PDF | Agrega A, B y C de Ejemplos/PDF, reordena y comprueba las páginas de la copia. |
| Imágenes a PDF | Carga los JPG y PNG de Ejemplos/Imagenes. Comprueba que cada imagen ocupe una página, esté completa y conserve sus proporciones y orden. |
| Navegación y temas | Recorre seis herramientas desde una pestaña sin multiplicar pestañas. Organizar/Extraer/Numerar conservan el PDF y sus cambios. Prueba claro, oscuro, Tab y foco visible. El popup conserva su menú compacto y sus accesos a pestaña. |
| Lote DOCX | Convierte ambos DOCX y comprueba que el ZIP contenga dos PDF. Cancela un lote en la pestaña y empieza otro. |
| Avisos de conversión | Convierte los dos DOCX en el popup y en la pestaña de lotes. Los avisos generales aparecen una vez, los propios indican su archivo y se borran al cambiar la selección. |
| Límites y uso sin conexión | Repite el recorrido sin conexión. Prueba el tope de 20 en el lote DOCX, la unión de PDF y la conversión de imágenes. |
| Actualización desde una versión anterior | Recarga la beta en la misma carpeta. Comprueba que el tema se conserve y que el lote esté disponible al abrirla. |

Para informar un fallo, indica la herramienta, el archivo sintético, los pasos, la versión y el resultado. Comprueba por separado guardar y cancelar en el diálogo nativo de impresión.
