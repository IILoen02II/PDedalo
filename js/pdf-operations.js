export const PDF_LIMIT_BYTES = 50 * 1024 ** 2;
export const PDF_TRANSFER_CHUNK = 4 * 1024 ** 2;
export const NUMBER_POSITIONS = ['left', 'center', 'right'];

export function parsePageRange(value, count) {
  if (!value.trim()) return [];
  const positions = new Set();
  for (const part of value.split(',')) {
    const match = /^\s*(\d+)\s*(?:[-–—]\s*(\d+)\s*)?$/.exec(part);
    if (!match) throw new Error('Usa números o rangos separados por comas, por ejemplo 2–4, 7.');
    const first = Number(match[1]), last = Number(match[2] ?? match[1]);
    if (first < 1 || last < first || last > count) {
      throw new Error(`Usa páginas del 1 al ${count} y escribe cada rango de menor a mayor.`);
    }
    for (let n = first; n <= last; n++) positions.add(n - 1);
  }
  return [...positions].sort((a, b) => a - b);
}

export function formatPageRange(positions) {
  const groups = [];
  for (const position of positions) {
    const n = position + 1;
    const last = groups.at(-1);
    if (last && last[1] + 1 === n) last[1] = n;
    else groups.push([n, n]);
  }
  return groups.map(([first, last]) => first === last ? String(first) : `${first}–${last}`).join(', ');
}

export function readNumbering(position, value, count) {
  const start = Number(value);
  if (!NUMBER_POSITIONS.includes(position) || !/^\d+$/.test(String(value)) ||
      !Number.isSafeInteger(start) || start < 1 || start + count - 1 > 999999) return null;
  return { position, start };
}

export function visibleBox(page) {
  const media = page.getMediaBox(), crop = page.getCropBox();
  const x = Math.max(media.x, crop.x), y = Math.max(media.y, crop.y);
  const width = Math.min(media.x + media.width, crop.x + crop.width) - x;
  const height = Math.min(media.y + media.height, crop.y + crop.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : media;
}

export function numberLayout(page, rotation, position) {
  const box = visibleBox(page);
  const sideways = rotation === 90 || rotation === 270;
  const width = sideways ? box.height : box.width;
  const height = sideways ? box.width : box.height;
  const margin = Math.min(24, width * .1, height * .12);
  const size = Math.min(12, height * .1, width * .17);
  const anchor = position === 'left' ? margin : position === 'right' ? width - margin : width / 2;
  return { box, width, height, size, anchor, baseline: margin };
}

// El pie se calcula en la página que ve el lector y luego se convierte al espacio PDF.
export function fromVisiblePoint(box, rotation, x, y) {
  const { width, height } = box;
  const offset = rotation === 90 ? [width - y, x] : rotation === 180 ? [width - x, height - y]
    : rotation === 270 ? [y, height - x] : [x, y];
  return { x: box.x + offset[0], y: box.y + offset[1] };
}

// copyPages arrastra el objeto de otra página si un enlace, un marcador o un campo de formulario llega a ella:
// el PDF mostraría solo las páginas elegidas, pero el archivo conservaría texto y datos de las demás.
// Se vacían esas páginas, se sueltan los campos ajenos y se borra todo lo que ya no se alcanza.
// Llamar después de añadir las páginas y de flush(), justo antes de save().
export function dropForeignPages(pdf, { PDFName, PDFNull, PDFRef, PDFDict, PDFArray, PDFStream }) {
  const context = pdf.context;
  const keep = new Set(pdf.getPages().map(page => page.ref.tag));
  const pageName = PDFName.of('Page'), typeName = PDFName.of('Type');
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFDict ? object : object instanceof PDFStream ? object.dict : null;
    if (dict && dict.get(typeName) === pageName && !keep.has(ref.tag)) context.assign(ref, PDFNull);
  }
  // Un campo padre enlaza con sus hijos de todas las páginas. La copia no tiene AcroForm: basta conservar el enlace
  // de cada anotación hacia su padre, del que hereda el tipo y el valor.
  const kids = PDFName.of('Kids'), parentName = PDFName.of('Parent');
  for (const page of pdf.getPages()) {
    const annots = page.node.Annots();
    for (let index = 0; index < (annots?.size() ?? 0); index++) {
      const climbed = new Set();
      let field = context.lookup(annots.get(index));
      while (field instanceof PDFDict && !climbed.has(field)) {
        climbed.add(field);
        field.delete(kids);
        field = context.lookup(field.get(parentName));
      }
    }
  }
  const seen = new Set();
  const stack = [];
  const visit = object => {
    if (object instanceof PDFRef) {
      if (!seen.has(object.tag)) { seen.add(object.tag); stack.push(object); }
    } else if (object instanceof PDFDict) for (const value of object.values()) visit(value);
    else if (object instanceof PDFArray) for (let index = 0; index < object.size(); index++) visit(object.get(index));
    else if (object instanceof PDFStream) visit(object.dict);
  };
  for (const root of [context.trailerInfo.Root, context.trailerInfo.Info, context.trailerInfo.Encrypt]) visit(root);
  while (stack.length) visit(context.lookup(stack.pop()));
  for (const [ref] of [...context.enumerateIndirectObjects()]) if (!seen.has(ref.tag)) context.delete(ref);
}
