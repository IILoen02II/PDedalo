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
