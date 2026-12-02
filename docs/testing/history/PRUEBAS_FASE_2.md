# Pruebas de fase 2: conversión individual gratuita

Base: `main`, commit `795d563`. La [fase 1](PRUEBAS_FASE_1.md) ya quedó cerrada, incluida la aprobación manual del rechazo de dos archivos, así que no se creó otro commit de cierre.

## Comprobaciones automáticas

- `node --test`: 15 pruebas aprobadas. El flujo de interfaz usa DOM y motor simulados. Comprueba selección y arrastre, nombre y tamaño, estado de trabajo y bloqueo, rechazo múltiple, recuperación de un DOCX inválido, dos representaciones en la misma sesión, reintento de descarga y conservación de la acción de impresión.
- La prueba comprueba los nombres y el contenido simulado de ambas descargas, incluidos espacios, ñ y extensión `.DOCX` en el segundo archivo. Comprueba que la URL Blob se revoca al cambiar de archivo o salir, y que se elimina el enlace y se revoca la URL si falla la activación de la descarga.
- `node tools/verify.mjs`: aprobada la verificación de sintaxis, referencias locales, hashes y licencias.

El flujo ya aceptaba un DOCX, conservaba su nombre base en el PDF, mostraba una vista previa y permitía procesar documentos consecutivos. Se ajustó la indicación de tamaño: los documentos pequeños ya no aparecen como `0.00 MiB`. Se añadió limpieza del enlace y la URL temporal si falla el inicio de la descarga. Los límites técnicos y la impresión se conservaron.

## Evidencia en Chrome

La matriz de fase 1 contiene la aprobación manual del usuario de la vista previa y descarga, las conversiones consecutivas, el uso sin conexión y las demás comprobaciones de esa fase. Esa evidencia corresponde a la base, no a una repetición con estos cambios. No se ejecutó Chrome en esta sesión: los resultados automáticos no acreditan la descarga real ni la operación sin conexión.

## Pruebas manuales aprobadas, reportadas por el usuario

1. **Aprobada.** En Chrome verificó el tamaño mostrado de `01-simple-sintetico.docx`, descargó el PDF y comprobó que podía abrirlo.
2. **Aprobada.** Sin recargar y en modo Offline, arrastró `10-Informe con espacios tildes y ñ-sintetico.docx`. Confirmó que la descarga anterior quedó deshabilitada hasta representar el segundo documento. Descargó y abrió el PDF, que conservó los espacios, las tildes y la ñ del nombre.

**Fase 2 completada.** Ambas comprobaciones pendientes en Chrome fueron aprobadas por el usuario. La paginación, la orientación y los documentos complejos se evalúan en fase 3.
