// Lista las líneas de una página (posición y de la línea base, en pt) de uno o varios PDF.
// Uso: node lines.mjs <página> <pdf>...
import { readFile } from 'node:fs/promises';

const lib = new URL('../../../lib/pdfjs/', import.meta.url);
const pdfjs = await import(new URL('pdf.mjs', lib).href);
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.mjs', lib).href;
const r = n => Math.round(n * 10) / 10;
const [pageNumber, ...files] = process.argv.slice(2);
for (const file of files) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await readFile(file)), verbosity: 0 }).promise;
  const items = (await (await doc.getPage(Number(pageNumber))).getTextContent()).items.filter(i => i.str.trim());
  const lines = new Map();
  for (const i of items) { const y = r(i.transform[5]); lines.set(y, (lines.get(y) ?? '') + i.str); }
  console.log('==', file.split(/[\\/]/).pop());
  let previous;
  for (const [y, text] of [...lines].sort((a, b) => b[0] - a[0])) {
    console.log(String(y).padStart(6), String(previous === undefined ? '' : r(previous - y)).padStart(5), text.slice(0, Number(process.env.WIDTH ?? 60)));
    previous = y;
  }
}
