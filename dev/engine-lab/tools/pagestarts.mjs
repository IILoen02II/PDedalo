// Compara el comienzo de cada página de un PDF de referencia (Word) con otros PDF.
// Uso: node pagestarts.mjs <referencia.pdf> <candidato.pdf>...
import { readFile } from 'node:fs/promises';

const lib = new URL('../../../lib/pdfjs/', import.meta.url);
const pdfjs = await import(new URL('pdf.mjs', lib).href);
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.mjs', lib).href;
const norm = s => s.replace(/[\s.…]+/g, ' ').trim();

async function starts(file) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await readFile(file)), verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const [, , w, h] = page.view;
    const text = norm((await page.getTextContent()).items.map(t => t.str).join(' '));
    pages.push({ text, key: text.slice(0, 40), orient: w > h ? 'H' : 'V' });
  }
  return pages;
}
const [reference, ...candidates] = process.argv.slice(2);
const ref = await starts(reference);
for (const candidate of candidates) {
  const pages = await starts(candidate);
  // Una página coincide si empieza con el mismo texto que la página de Word del mismo número.
  const same = ref.filter((p, i) => pages[i] && p.key === pages[i].key && p.orient === pages[i].orient).length;
  // Primera página que se separa.
  const first = ref.findIndex((p, i) => !pages[i] || p.key !== pages[i].key || p.orient !== pages[i].orient);
  console.log(`${candidate.split(/[\\/]/).pop()}: ${pages.length} págs (Word ${ref.length}); inicios iguales ${same}/${ref.length}; primera diferencia en la ${first < 0 ? '—' : first + 1}`);
  if (process.env.DETAIL) ref.forEach((p, i) => console.log(`  ${String(i + 1).padStart(2)} ${p.orient} ${p.key.padEnd(40)} | ${pages[i]?.orient ?? '-'} ${pages[i]?.key ?? ''}`));
}
