import { PDF_LIMIT_BYTES } from './pdf-operations.js';

export const COMPOSE_LIMITS = Object.freeze({
  files: 20,
  totalBytes: 80 * 1024 ** 2,
  pdfBytes: PDF_LIMIT_BYTES,
  imageBytes: 20 * 1024 ** 2,
  imagePixels: 24_000_000,
  imageSide: 8192,
  pagesPerPdf: 200,
  totalPages: 400
});

export function composeFileBytes(mode) {
  return mode === 'unir' ? COMPOSE_LIMITS.pdfBytes : COMPOSE_LIMITS.imageBytes;
}

export const isComposeMode = mode => mode === 'unir' || mode === 'imagenes';
