// Mide páginas, tamaños, texto e imágenes (posición en pt, origen arriba-izquierda).
// Uso: node analyze.mjs <pdf>...
import { readFile } from 'node:fs/promises';
const lib = new URL('../../../lib/pdfjs/', import.meta.url);
const pdfjs = await import(new URL('pdf.mjs', lib).href);
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.mjs', lib).href;
const OPS = pdfjs.OPS;
const mul = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
const r1 = n => Math.round(n * 10) / 10;
for (const file of process.argv.slice(2)) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await readFile(file)), verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const [, , w, h] = page.view;
    const text = (await page.getTextContent()).items.map(t => t.str).join('').length;
    const ops = await page.getOperatorList();
    let ctm = [1, 0, 0, 1, 0, 0]; const stack = []; const images = [];
    ops.fnArray.forEach((fn, k) => {
      const a = ops.argsArray[k];
      if (fn === OPS.save) stack.push(ctm);
      else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
      else if (fn === OPS.transform) ctm = mul(ctm, a);
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) {
        const xs = [ctm[4], ctm[4] + ctm[0], ctm[4] + ctm[2], ctm[4] + ctm[0] + ctm[2]];
        const ys = [ctm[5], ctm[5] + ctm[1], ctm[5] + ctm[3], ctm[5] + ctm[1] + ctm[3]];
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        images.push({ left: r1(x0), top: r1(h - y1), w: r1(x1 - x0), h: r1(y1 - y0), out: x0 < -0.5 || y0 < -0.5 || x1 > w + 0.5 || y1 > h + 0.5 });
      }
    });
    pages.push({ n: i, size: `${r1(w)}x${r1(h)}`, text, images });
  }
  console.log(JSON.stringify({ file: file.split(/[\\/]/).pop(), pages: doc.numPages, detail: pages }));
}
