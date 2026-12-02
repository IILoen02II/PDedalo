import { COMPOSE_LIMITS } from './compose-config.js';

async function readSourcePdf(file, PDFDocument) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-')) {
    throw new Error('El archivo no tiene una cabecera PDF válida.');
  }
  try { return await PDFDocument.load(bytes, { updateMetadata: false }); }
  catch (error) {
    throw new Error(error.name === 'EncryptedPDFError' ? 'El PDF está protegido con contraseña.'
      : 'No se pudo leer el PDF. Puede estar dañado o ser incompatible.');
  }
}

async function imageType(file) {
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return 'image/png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  throw new Error('El archivo debe ser una imagen JPG o PNG.');
}

async function withBitmap(file, type, action) {
  let bitmap;
  try {
    // El navegador aplica la orientación EXIF para la miniatura y para el PDF.
    try { bitmap = await createImageBitmap(file.slice(0, file.size, type), { imageOrientation: 'from-image' }); }
    catch { throw new Error('No se pudo abrir la imagen. Puede estar dañada.'); }
    if (bitmap.width > COMPOSE_LIMITS.imageSide || bitmap.height > COMPOSE_LIMITS.imageSide ||
        bitmap.width * bitmap.height > COMPOSE_LIMITS.imagePixels) {
      throw new Error('La imagen excede 8 192 px por lado o 24 megapíxeles.');
    }
    return await action(bitmap);
  } finally { bitmap?.close(); }
}

async function raster(bitmap, type, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  try {
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('No se pudo preparar la imagen.'));
    }, type, .92));
  } finally { canvas.width = 0; canvas.height = 0; }
}

export async function inspectSource(file, mode, { PDFDocument }) {
  if (mode === 'unir') {
    const pdf = await readSourcePdf(file, PDFDocument);
    const pages = pdf.getPageCount();
    if (!pages || pages > COMPOSE_LIMITS.pagesPerPdf) throw new Error('Se admiten PDF de 1 a 200 páginas.');
    return { file, pages };
  }
  const type = await imageType(file);
  const thumbnail = await withBitmap(file, type, bitmap => raster(bitmap, type, 240));
  return { file, pages: 1, type, thumbnail: URL.createObjectURL(thumbnail) };
}

export function fittedImage(width, height) {
  const box = width > height ? [841.89, 595.28] : [595.28, 841.89];
  const margin = 24;
  const scale = Math.min((box[0] - 2 * margin) / width, (box[1] - 2 * margin) / height);
  const w = width * scale, h = height * scale;
  return { box, width: w, height: h, x: (box[0] - w) / 2, y: (box[1] - h) / 2 };
}

export async function composePdf(sources, mode, { PDFDocument }) {
  const result = await PDFDocument.create();
  for (const source of sources) {
    try {
      if (mode === 'unir') {
        const pdf = await readSourcePdf(source.file, PDFDocument);
        for (const page of await result.copyPages(pdf, pdf.getPageIndices())) result.addPage(page);
      } else {
        const { blob, geometry } = await withBitmap(source.file, source.type, async bitmap => ({
          blob: await raster(bitmap, source.type, 2000),
          geometry: fittedImage(bitmap.width, bitmap.height)
        }));
        const bytes = await blob.arrayBuffer();
        const image = source.type === 'image/png' ? await result.embedPng(bytes) : await result.embedJpg(bytes);
        const { box, ...dimensions } = geometry;
        result.addPage(box).drawImage(image, dimensions);
      }
    } catch (error) {
      throw new Error(`${source.file.name}: ${error.message}`);
    }
  }
  return result.save();
}
