// Límites de evaluación, no promesas de aislamiento frente a archivos hostiles.
export const LIMITS = Object.freeze({
  inputBytes: 20 * 1024 * 1024,
  expandedBytes: 64 * 1024 * 1024,
  entryBytes: 16 * 1024 * 1024,
  xmlBytes: 8 * 1024 * 1024,
  entries: 2000,
  pages: 150,
  canvasSide: 8192,
  canvasPixels: 24_000_000,
  totalCanvasPixels: 500_000_000,
  imagePixels: 24_000_000,
  assetWaitMs: 15000,
  scale: 2,
  jpegQuality: 0.92,
  overflowTolerancePx: 3
});

export const BATCH_LIMITS = Object.freeze({
  files: 20,
  inputBytes: 80 * 1024 ** 2,
  pdfBytes: 100 * 1024 ** 2
});
