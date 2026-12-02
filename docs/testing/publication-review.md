# Revisión previa a hacer público PDedalo

**22 de noviembre de 2026. Estado: revisión de publicación.** La auditoría original se realizó antes de la limpieza del historial y no ejecutó pruebas ni compilaciones.

> **Actualización del 2 de diciembre de 2026.** El historial revisado aquí se sustituye por un repositorio nuevo, con un historial nuevo, sin datos personales y con la dirección noreply de GitHub. Este informe queda solo como registro; los SHA que cita no existen en el repositorio nuevo.

## Alcance

Se actualizaron las referencias de los remotos y etiquetas con `git fetch --all --tags`. La copia no es superficial. Se revisaron los diez commits alcanzables por las referencias locales/remotas, desde `56ab774` hasta `a471813`, sus árboles y 250 versiones distintas de archivos (blobs). Se buscaron nombres de archivos sensibles, claves privadas, formatos habituales de tokens, claves de servicios, JWT, credenciales en URL, asignaciones literales de contraseña/licencia y datos de contacto o rutas personales. Los DOCX ZIP legibles se inspeccionaron como XML/relaciones, sin representar ni convertir documentos. También se revisaron los archivos y las referencias de scripts actuales.

`git fsck --full --no-reflogs --unreachable` encontró 150 blobs locales sin commit alcanzable; se aplicó la misma búsqueda textual como comprobación adicional. No son commits publicados y no se incorporan mediante este commit ni un push normal. No se borraron ni se modificó el historial. Esta revisión no garantiza la ausencia de secretos ofuscados o de datos incrustados en imágenes, fuentes o binarios; tampoco inspecciona pedidos privados, perfiles de Chrome, otros equipos, adjuntos de issues, artefactos remotos o copias ajenas al repositorio.

## Hallazgos

| Ubicación | Commits o alcance | Resultado y acción |
| --- | --- | --- |
| Metadatos Git de autor y confirmador; sin ruta de archivo | Historial de la rama principal | La limpieza posterior sustituyó el correo personal de autor y confirmador por la dirección noreply de GitHub. |
| `lib/html2canvas/package.json`, `lib/jspdf/vendor.js` | Desde `56ab774`, presentes hasta `a471813` | Correos públicos de atribución de los autores originales. No son datos del comprador de PDedalo. Conservar los avisos y licencias. |
| `lib/html2canvas/vendor.js`, `lib/pdfjs/pdf.mjs` | html2canvas desde `56ab774`; PDF.js desde `475d86a` | Coincidencias de palabras de contraseña en código genérico de interfaz. Revisadas como falsos positivos; no se identificó una credencial. No modificar las bibliotecas ni sus hashes por este motivo. |
| `tests/fixtures/` | Historial revisado y árbol actual | Documentos PDF/DOCX versionados con nombres sintéticos y recursos JPG/PNG sintéticos. No se identificaron documentos personales en las rutas versionadas. Las fuentes de los ejemplos están en los generadores y scripts de pruebas. |
| `tests/license.test.mjs`, `tools/check-popup.mjs`, `tools/check-pagination.mjs` | Historial revisado y árbol actual | Datos de activación y proveedor simulados para pruebas, no claves del usuario emitidas por Lemon Squeezy. No deben confundirse con una prueba real del proveedor. |
| `license.local.json` local | Ignorado; sin commits en el historial revisado | Contiene solo los campos públicos `storeId`, `productId` y `checkoutUrl`. No se reproducen sus valores. Mantener fuera de Git; la configuración de ejemplo versionada no contiene una clave. |
| `.build/` y ZIP locales | Ignorados; fuera de los árboles publicados revisados | Paquetes y material temporal de trabajo; no se añaden. Esta revisión no autoriza publicar su contenido ni acredita todos sus archivos como libres de información personal. |
| `Registro_avances_profesionales.md` | Apareció sin seguimiento al inicio; dejó de estar presente durante la revisión | No se editó, trasladó ni añadió al commit. No existe en los árboles de los diez commits revisados. No se publica ni se infiere la ausencia de datos privados por su nombre. |

No se identificó una credencial expuesta ni una clave de licencia real en el contenido Git revisado. Por ello no se solicita revocar una clave concreta. Esto es una revisión por patrones e inspección, no una certificación exhaustiva de seguridad.

## Antes de cambiar a público

1. Verificar que los nuevos commits usen el correo noreply de GitHub.
2. Confirmar la actualización del historial de GitHub y de cualquier copia que vaya a seguir en uso.
3. Si posteriormente se descubre una credencial real, **revocarla o rotarla primero** en su proveedor. Después habría que eliminarla de todas las versiones afectadas del historial, revisar ramas/etiquetas y coordinar copias y cachés remotas. Borrarla solo del archivo actual no la elimina de Git. No publicar el repositorio antes de terminar esa revisión.
4. Mantener excluidos los documentos personales, las claves, los pedidos, la configuración local y las compilaciones. Revisar cualquier contenido nuevo antes de cambiar la visibilidad.

El propietario decide cuándo cambiar la visibilidad del repositorio.
