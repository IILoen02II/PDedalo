import { LIMITS } from './config.js';

// Todos los textos propios de la interfaz y los errores se mantienen aquí.
export const T = Object.freeze({
  title: 'DOCX a PDF · PDedalo',
  notice: 'Compara el PDF con el original: pueden cambiar el contenido, el formato y la paginación.',
  privacy: 'Procesamiento local en memoria. No se envían documentos a servidores ni se conservan al cerrar la pestaña.',
  select: `Selecciona archivos DOCX (máximo ${LIMITS.inputBytes / 1024 ** 2} MiB por archivo)`,
  dropHelp: 'También puedes soltar archivos DOCX en esta zona.',
  handoffError: 'No se pudo abrir el lote. Se conservó la selección. Vuelve a intentarlo.',
  progress: 'Progreso de la operación',
  render: 'Representar documento', download: 'Descargar PDF', print: 'Guardar mediante impresión',
  preview: 'Vista previa', previewHelp: 'Revisa las páginas y las advertencias antes de exportar.',
  raster: 'La descarga usa LibreOffice incluido en la extensión: el PDF conserva el texto seleccionable. Si se usa el motor básico de respaldo (se avisa), las páginas son imágenes.',
  printing: 'Guardar mediante impresión imprime la vista previa; con LibreOffice, la descarga directa da mejor calidad.',
  fidelity: 'Ninguna de las dos opciones garantiza una copia idéntica del original.',
  open: 'Abrir herramienta', idle: 'Selecciona un documento para comenzar.',
  selected: 'Archivo listo para validar y representar.', reading: 'Leyendo y validando el contenedor DOCX…',
  rendering: 'Representando el documento… No hay progreso medible en esta etapa.',
  ready: 'Vista previa lista. Revisa el contenido antes de descargar o imprimir.',
  preparing: 'Esperando imágenes y fuentes…', printingStatus: 'Diálogo de impresión abierto. Elige Guardar como PDF; revisa tamaño de papel, escala y encabezados del navegador.',
  printed: 'Diálogo de impresión cerrado. No se puede comprobar si guardaste o cancelaste.',
  done: 'PDF preparado; se solicitó la descarga local.',
  engine: 'No se pudo iniciar el motor local. Recarga la extensión y revisa que lib/ esté completa.',
  extension: 'Selecciona un archivo con extensión .docx. Los archivos .doc antiguos no son compatibles.',
  inputLimit: 'El archivo está vacío o supera el límite de entrada configurado.',
  notZip: 'No es un contenedor DOCX compatible. Puede ser un .doc antiguo, un archivo cifrado con contraseña o un archivo dañado; no es posible distinguirlos con certeza.',
  zip: 'Contenedor ZIP dañado o no compatible (también puede estar cifrado).',
  encrypted: 'El ZIP indica cifrado. Los documentos protegidos con contraseña no son compatibles.',
  zipLimit: 'El contenido descomprimido, el número de partes o una parte individual supera los límites configurados.',
  structure: 'El archivo no tiene la estructura de un DOCX compatible. Se requiere word/document.xml y el tipo de documento Word sin macros.',
  xml: 'El documento contiene XML dañado o una construcción XML no admitida.',
  empty: 'No se encontró contenido representable en el documento.',
  renderError: 'No se pudo representar el documento. Puede estar dañado o usar características no compatibles. Puedes seleccionar otro archivo y reintentar.',
  captureError: 'No se pudo capturar o generar el PDF. Reduce la complejidad del documento o prueba la impresión.',
  captureLimit: 'Una página o el conjunto de páginas excede los límites de captura. Revisa los desbordamientos; no se ha generado un PDF parcial.',
  captureOverflow: 'No se generó el PDF por imágenes porque se detectó un posible recorte. Revisa la vista previa de impresión o ajusta el DOCX.',
  assetError: 'Una imagen o fuente no pudo cargarse dentro del tiempo límite. No se exportó un resultado incompleto.',
  pageLimit: 'El motor produjo demasiadas páginas para los límites configurados.',
  layoutChanged: 'Las dimensiones de las páginas cambiaron. Vuelve a representar el documento.',
  external: n => `Se bloquearon ${n} relaciones o referencias externas. Su contenido no aparecerá. Los enlaces de la vista previa están desactivados.`,
  omitted: n => `Se omitieron ${n} elementos no admitidos por seguridad (HTML incrustado, objetos o imágenes no rasterizadas, entre otros). Puede faltar contenido.`,
  fontWarning: 'Las fuentes incrustadas están desactivadas. Se usan fuentes instaladas y sustituciones; comprueba los saltos y los caracteres.',
  paginationWarning: 'La paginación de PDedalo puede diferir de Word. Revisa los saltos antes de exportar.',
  loFontWarning: 'LibreOffice usa sus fuentes incluidas y las incrustadas en el documento. Arial, Times New Roman, Courier New, Calibri y Cambria se sustituyen por equivalentes con las mismas medidas; otras fuentes pueden cambiar de aspecto.',
  loPaginationWarning: 'El número de páginas y algunos saltos pueden diferir de Word, sobre todo con tablas largas o muchas secciones. Los números del índice se calculan con la paginación de este PDF.',
  loPageRefs: 'No se pudieron calcular los números de página del índice; se muestran los guardados en el documento.',
  loOversize: 'Hay imágenes o dibujos más grandes que la hoja: LibreOffice los recorta al borde. Revisa esas páginas.',
  loFallback: 'El motor LibreOffice no respondió a tiempo o falló con este documento. Se usó el motor básico: páginas como imágenes y paginación menos fiel.',
  autoPages: n => `Se añadieron ${n} páginas separando bloques completos de contenido.`,
  textBoxes: n => `Se conservó como texto lineal el contenido de ${n} cuadros de Word antiguos. Su posición y decoración pueden cambiar.`,
  overflow: pages => `Posible recorte o solapamiento en páginas: ${pages.join(', ')}. La descarga por imágenes se detendrá si el problema persiste. La impresión puede redistribuir el contenido; revisa su vista previa.`,
  fallback: 'No se pudo obtener el tamaño nominal de alguna página; se usó su tamaño HTML medido.',
  images: n => `Se comprobaron ${n} imágenes internas. Revisa su aspecto en ambas salidas.`,
  capturing: (n, total) => `Capturando página ${n} de ${total}…`,
  validating: (n, total) => `Validando parte ${n} de ${total}…`,
  file: (name, size) => `${name} · ${size}`,
  metrics: (pages, ms, bytes) => `${pages} página(s) del motor · representación y validación: ${(ms / 1000).toFixed(2)} s${bytes == null ? '' : ` · último PDF: ${formatBytes(bytes)}`}`,
  pdfTime: ms => ` · generación de PDF: ${(ms / 1000).toFixed(2)} s`
});
// La sustitución de fuentes y la paginación se avisan en todos los documentos.
// En un lote se muestran una vez; el resto corresponde a cada archivo.
export function documentWarnings(warnings) {
  return warnings.filter(text => ![T.fontWarning, T.paginationWarning, T.loFontWarning, T.loPaginationWarning].includes(text));
}
export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(2)} KiB`;
  return `${(bytes / 1024 ** 2).toFixed(2)} MiB`;
}
export class PrototypeError extends Error {
  constructor(code, options) { super(T[code] || T.renderError, options); this.code = code; }
}
