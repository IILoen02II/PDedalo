# Pruebas de fase 1

La confirmación manual de fase 0 se conserva [en su propio registro](PRUEBAS_FASE_0.md).

## Evidencia manual reportada por el usuario

El usuario probó personalmente en Chrome la versión publicada en `main`, en un commit del historial anterior del repositorio, ya retirado, y confirmó que funcionó bien en los flujos que revisó. No detalló qué casos ejecutó ni aportó resultados individuales. Esta confirmación respalda los flujos revisados en conjunto, pero no permite marcar casos específicos como aprobados.

En el seguimiento, el usuario reportó aprobadas las pruebas 1, 3, 4, 5 y 6 de la tabla de repetición de Chrome. En la prueba 2 confirmó la conversión de dos archivos por separado sin recargar. Observó que el arrastre funciona, pero que faltaba una señal clara al pasar sobre la zona de suelta. No confirmó el rechazo al soltar ambos archivos juntos.

| Prueba | Resultado reportado por el usuario |
| --- | --- |
| 1. Teclado, vista previa y descarga | Aprobado |
| 2a. Dos conversiones individuales sin recargar | Aprobado |
| 2b. Rechazo al soltar dos DOCX juntos desde el Explorador | Aprobado |
| 3. Recuperación tras archivo inválido | Aprobado |
| 4. Impresión y revisión del PDF | Aprobado |
| 5. Tráfico normal y recurso externo en DevTools | Aprobado |
| 6. Offline, consola y almacenamiento | Aprobado |

**Estado: fase 1 completada.** Los casos obligatorios de la matriz cuentan con resultados aprobados reportados por el usuario en Chrome. Las 15 pruebas automatizadas y la verificación de integridad se registran por separado.

En el primer intento de la prueba 2b, la zona se resaltó pero no apareció el aviso. Tras separar el selector nativo de la zona de suelta y colocar el aviso dentro del recuadro, el usuario repitió el caso en Chrome. Confirmó que al soltar los dos archivos juntos en el recuadro azul apareció «Suelta un solo archivo DOCX» y la vista previa anterior quedó intacta.

## Ejecutado en esta versión

- `node --test`: 15 aprobadas. Se mantuvieron los 14 casos anteriores y se añadió la regresión del polyfill. La prueba de interfaz usa DOM y motor simulados: representa un archivo, comprueba el bloqueo, solicita descarga e impresión, rechaza un lote, recibe un error de ZIP y representa otro documento.
- `node tools/verify.mjs`: hashes y licencias de las cuatro distribuciones, sintaxis y referencias locales correctas. La prueba del manifiesto confirma MV3 y ausencia de permisos y hosts; la CSP no cambió.

## JSZip: observación corregida

En el `dist/jszip.js` oficial de JSZip 3.10.2, línea 11413, la rama de callbacks no funcionales del polyfill de `setImmediate` compilaba texto con `new Function`. Ahora lanza `TypeError: Callback must be a function`. El resto de la programación y cancelación de callbacks se conserva.

La prueba de V8 comprueba que la generación de código a partir de cadenas está bloqueada, lee el XML de un DOCX sintético comprimido con DEFLATE y confirma que un callback de función recibe sus argumentos y un callback de texto produce el error explícito. Las pruebas pasan sin adaptador, por lo que se retiró de `bootstrap.js`. Otra prueba carga las cuatro UMD y genera un PDF sintético. El verificador busca llamadas directas a `eval` y `Function` en `js/` y `lib/` y no encontró coincidencias. Es una comprobación textual, no una auditoría exhaustiva de llamadas indirectas.

Se reprodujo el parche desde el tarball oficial de fase 0, extraído fuera de la extensión. [INTEGRITY.json](../../../lib/INTEGRITY.json) conserva la versión, la fuente y ambos hashes. La extensión carga solo el derivado; la CSP, los permisos y las licencias se conservaron.

## Cómo reproducir la prueba 2b en Chrome

La corrección añade un fondo azul claro y un borde sólido durante el arrastre. La suite automatizada pasó de nuevo (15 pruebas); con eventos y motor simulados comprobó la señal al entrar, su retirada al salir o soltar, el mensaje «Suelta un solo archivo DOCX», la ausencia de una nueva representación y la conservación de la vista previa anterior. También pasó el verificador de integridad. No se ejecutó un arrastre real desde el Explorador en esta sesión.

1. En `chrome://extensions`, recarga PDedalo y vuelve a abrir la herramienta. Representa `01-simple-sintetico.docx` para tener una vista previa de referencia.
2. En el Explorador, selecciona juntos `01-simple-sintetico.docx` y `03-saltos-sintetico.docx`. Arrastra ambos sobre la zona: debe resaltarse. Sal sin soltar para comprobar que se apaga; vuelve a entrar y suelta ambos.
3. Debe desaparecer el resaltado y aparecer «Suelta un solo archivo DOCX». Comprueba que no se inicia ninguna conversión, que la vista y el nombre anteriores permanecen y que **Descargar PDF** sigue disponible.
