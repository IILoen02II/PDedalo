// Operaciones sobre el PDF con pdf-lib. PDFLib se recibe por parámetro (global en el navegador, cargado en las pruebas).
import { dropForeignPages, fromVisiblePoint, visibleBox } from './pdf-operations.js';
import { overlayLayout, placeStamp, signatureRect, STAMP_COLORS } from './apply-logic.js';
import { APPLY_LIMITS } from './apply-config.js';

export function pageGeometry(page) {
  const box = visibleBox(page);
  const rotation = ((Math.round(page.getRotation().angle / 90) * 90) % 360 + 360) % 360;
  const sideways = rotation === 90 || rotation === 270;
  return { box, rotation, width: sideways ? box.height : box.width, height: sideways ? box.width : box.height };
}

export async function splitPdf(pdf, group, PDFLib) {
  const out = await PDFLib.PDFDocument.create();
  const pages = pdf.getPages();
  const copies = await out.copyPages(pdf, group);
  for (const [index, page] of copies.entries()) {
    page.setRotation(PDFLib.degrees(pages[group[index]].getRotation().angle));
    out.addPage(page);
  }
  await out.flush();
  dropForeignPages(out, PDFLib);
  return out.save();
}

// Copia una sola página en un documento nuevo (para la vista previa de las demás herramientas).
export async function singlePagePdf(pdf, index, PDFLib) {
  const out = await PDFLib.PDFDocument.create();
  const [page] = await out.copyPages(pdf, [index]);
  page.setRotation(PDFLib.degrees(pdf.getPages()[index].getRotation().angle));
  out.addPage(page);
  return out;
}

const heavyFilters = new Set(['JPXDecode', 'JBIG2Decode', 'CCITTFaxDecode']);

// PDF.js (sin los decodificadores de JPEG 2000, JBIG2 y fax) omitiría estas imágenes sin avisar.
export function unsupportedImages(pdf, { PDFName, PDFStream, PDFArray }) {
  const found = new Set();
  const subtype = PDFName.of('Subtype'), filterKey = PDFName.of('Filter');
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFStream) || object.dict.get(subtype) !== PDFName.of('Image')) continue;
    const filter = object.dict.lookup(filterKey);
    const names = filter instanceof PDFArray ? filter.asArray().map(item => item.toString().slice(1)) : filter ? [filter.toString().slice(1)] : [];
    for (const name of names) if (heavyFilters.has(name)) found.add(name);
    const width = Number(object.dict.lookup(PDFName.of('Width'))?.asNumber?.() ?? 0);
    const height = Number(object.dict.lookup(PDFName.of('Height'))?.asNumber?.() ?? 0);
    if (width * height > APPLY_LIMITS.imagePixels) found.add('grande');
  }
  return [...found];
}

function drawAt(page, geometry, x, y, extra) {
  return { ...fromVisiblePoint(geometry.box, geometry.rotation, x, y), ...extra };
}

export async function watermarkPdf(pdf, positions, options, PDFLib) {
  const { rgb, degrees, StandardFonts } = PDFLib;
  const pages = pdf.getPages();
  let font, image, ratio, fontWidth;
  if (options.kind === 'text') {
    font = await pdf.embedFont(StandardFonts.HelveticaBold);
    try { font.encodeText(options.text); }
    catch { throw new Error('El texto solo admite letras latinas, números y signos habituales. Quita emojis, saltos de línea o caracteres de otros alfabetos.'); }
    fontWidth = font.widthOfTextAtSize(options.text, 100);
    ratio = fontWidth / 72;
  } else {
    image = options.image.type === 'image/png' ? await pdf.embedPng(options.image.bytes) : await pdf.embedJpg(options.image.bytes);
    ratio = image.width / image.height;
  }
  const [r, g, b] = STAMP_COLORS[options.color];
  for (const index of positions) {
    const geometry = pageGeometry(pages[index]);
    const stamp = placeStamp(geometry, ratio, options);
    const rotate = degrees(geometry.rotation + stamp.angle);
    if (font) {
      const size = stamp.width / fontWidth * 100;
      pages[index].drawText(options.text, drawAt(pages[index], geometry, stamp.x, stamp.y, {
        size, font, color: rgb(r, g, b), opacity: options.opacity, rotate }));
    } else {
      pages[index].drawImage(image, drawAt(pages[index], geometry, stamp.x, stamp.y, {
        width: stamp.width, height: stamp.height, opacity: options.opacity, rotate }));
    }
  }
}

function boundingBox(page) {
  const box = visibleBox(page);
  return { left: box.x, bottom: box.y, right: box.x + box.width, top: box.y + box.height };
}

export async function overlayPdf(pdf, source, pairs, options, PDFLib) {
  const { degrees } = PDFLib;
  const pages = pdf.getPages(), sources = source.getPages();
  const embedded = new Map();
  let empty = 0;
  for (const { page: index, source: sourceIndex } of pairs) {
    const sourcePage = sources[sourceIndex];
    if (!embedded.has(sourceIndex)) {
      try { embedded.set(sourceIndex, await pdf.embedPage(sourcePage, boundingBox(sourcePage))); }
      catch { embedded.set(sourceIndex, null); }
    }
    const form = embedded.get(sourceIndex);
    if (!form) { empty++; continue; }
    const base = pageGeometry(pages[index]), over = pageGeometry(sourcePage);
    // Un flujo propio para la capa nueva: así se puede colocar delante del contenido original.
    if (options.under) pages[index].getContentStream(false);
    const layout = overlayLayout(base, base.rotation, over, over.rotation);
    pages[index].drawPage(form, {
      ...fromVisiblePoint(base.box, base.rotation, layout.x, layout.y),
      xScale: layout.scale, yScale: layout.scale, rotate: degrees(layout.angle), opacity: options.opacity
    });
    if (options.under) {
      // La capa nueva queda al final de Contents: se pasa al principio para que el original la tape.
      const contents = pages[index].node.Contents();
      const last = contents.size() - 1;
      const ref = contents.get(last);
      contents.remove(last);
      contents.insert(0, ref);
    }
  }
  return { empty };
}

export async function signPdf(pdf, index, image, placement, PDFLib) {
  const { degrees } = PDFLib;
  const page = pdf.getPages()[index];
  const geometry = pageGeometry(page);
  const embedded = image.type === 'image/png' ? await pdf.embedPng(image.bytes) : await pdf.embedJpg(image.bytes);
  const rect = signatureRect(placement, embedded.width / embedded.height, geometry);
  page.drawImage(embedded, drawAt(page, geometry, rect.x, rect.y, {
    width: rect.width, height: rect.height, rotate: degrees(geometry.rotation) }));
}
