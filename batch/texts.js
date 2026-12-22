import { formatBytes } from '../js/texts.js';
import { BATCH_LIMITS as L } from './config.js';

export const B = Object.freeze({
  title: 'Conversión por lotes',
  notice: 'El ZIP reúne los PDF generados con LibreOffice, con texto seleccionable. Si se usa el motor básico de respaldo (se avisa), las páginas son imágenes.',
  select: `O elige archivos · Máx. ${L.files} · ${formatBytes(L.inputBytes)} en total`,
  drop: 'Suelta varios .docx',
  start: 'Convertir lote', cancel: 'Cancelar', download: 'Descargar todo (.zip)',
  preview: 'Representación temporal del documento actual',
  idle: 'Selecciona los documentos para comenzar.',
  waiting: 'Pendiente', cancelled: 'Cancelado', failed: 'Error',
  countLimit: `No se aceptó la selección: el máximo es ${L.files} archivos.`,
  totalInputLimit: `No se aceptó la selección: el tamaño total supera ${formatBytes(L.inputBytes)}.`,
  totalPdfLimit: `El PDF se omitió porque superaría el límite acumulado de ${formatBytes(L.pdfBytes)}.`,
  selected: n => `${n} archivo(s) seleccionado(s).`,
  converting: (n, total) => `Procesando archivo ${n} de ${total}…`,
  success: name => `Listo: ${name}`,
  packing: 'Preparando el ZIP…',
  done: n => `ZIP listo: incluye ${n} ${n === 1 ? 'PDF' : 'PDF distintos'}.`,
  empty: 'El lote no produjo ningún PDF válido.',
  cancelling: 'Cancelando… Se espera a que termine el paso actual.',
  stopped: 'Lote cancelado. No se conservó el ZIP. Selecciona archivos para empezar otro lote.',
  zipError: 'No se pudo preparar el ZIP local.',
  downloadError: 'No se pudo iniciar la descarga del ZIP.',
  downloaded: 'Se solicitó la descarga local del ZIP.'
});
