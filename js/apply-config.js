import { PDF_LIMIT_BYTES } from './pdf-operations.js';

export const APPLY_LIMITS = Object.freeze({
  pdfBytes: PDF_LIMIT_BYTES,
  pages: 200,
  outputBytes: 100 * 1024 ** 2,
  imageBytes: 10 * 1024 ** 2,
  imageSide: 8192,
  imagePixels: 24_000_000,
  totalPixels: 500_000_000,
  dpi: [96, 150, 300],
  jpegQuality: { alta: .92, media: .8 },
  stampText: 100,
  previewDelay: 250
});

export const APPLY_TOOLS = Object.freeze({
  dividir: { title: 'Dividir PDF', action: 'Dividir y descargar' },
  'pdf-imagenes': { title: 'PDF a imágenes', action: 'Convertir y descargar' },
  marca: { title: 'Marca de agua', action: 'Guardar una copia' },
  superponer: { title: 'Superponer PDF', action: 'Guardar una copia' },
  firmar: { title: 'Firma visual', action: 'Guardar una copia' }
});
