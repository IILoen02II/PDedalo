// Comprueba en Chrome real (sin conexión) Dividir, PDF a imágenes, Marca de agua, Superposición y Firma visual.
import assert from 'node:assert/strict';
import { readFile, unlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
const { JSZip, loadPdfLib } = createRequire(import.meta.url)('./fixture-utils.cjs');
const { PDFDocument } = loadPdfLib();

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function checkApply({ openPopup, openFrom, until, close, temp }) {
  const popup = await openPopup();
  const main = await openFrom(popup, 'popup-split', 'tool.html');
  const view = main.view;
  await view.command('Network.enable');
  await view.command('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await view.command('Emulation.setDeviceMetricsOverride', { width: 900, height: 1500, deviceScaleFactor: 1, mobile: false });
  await until(() => view("location.hash === '#dividir' && document.querySelector('#apply-editor')?.contentDocument?.querySelector('#apply-title')?.textContent === 'Dividir PDF'"), 'Dividir en la pestaña');
  const editor = body => view(`(async () => {
    const win = document.querySelector('#apply-editor').contentWindow, doc = win.document;
    const $ = id => doc.getElementById(id);
    const set = (id, value) => { const el = $(id); el.value = value; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); };
    const pick = (id, name, bytes, type) => { const t = new win.DataTransfer(); t.items.add(new win.File([bytes], name, { type })); $(id).files = t.files; $(id).dispatchEvent(new Event('change')); };
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    ${body}
  })()`);
  const route = async hash => {
    await view(`location.hash = '${hash}'`);
    await until(() => editor(`return doc.querySelector('[data-panel="${hash.slice(1)}"]')?.hidden === false`), `panel ${hash}`);
  };

  // PDF de prueba: 7 páginas, una con recorte y giros, creadas dentro de la propia página.
  const makePdf = `const make = async (label, pages = 7) => {
    const pdf = await win.PDFLib.PDFDocument.create();
    const font = await pdf.embedFont(win.PDFLib.StandardFonts.Helvetica);
    for (let i = 0; i < pages; i++) {
      const page = pdf.addPage();
      page.setSize(310, 460);
      if (i === 2) page.setRotation(win.PDFLib.degrees(90));
      page.drawText(label + ' ' + (i + 1), { x: 60, y: 220, font, size: 20 });
    }
    return Array.from(await pdf.save());
  };`;
  const load = async (name = 'prueba.pdf') => editor(`${makePdf} pick('apply-file', '${name}', new Uint8Array(await make('ORIGINAL')), 'application/pdf');
    for (let i = 0; i < 100 && !$('apply-info').textContent.includes('7 páginas'); i++) await wait(50);
    return $('apply-info').textContent;`);
  const download = async name => {
    const file = path.join(temp, name);
    const data = await until(async () => {
      const bytes = await readFile(file).catch(() => null);
      return bytes && bytes.length ? bytes : null;
    }, `descarga ${name}`);
    await unlink(file);
    return data;
  };
  const save = async () => editor("await wait(400); const save = $('apply-save'); for (let i = 0; i < 50 && save.disabled; i++) await wait(50); save.click(); return !save.disabled;");
  // Texto de cada página de un PDF, leído con PDF.js dentro de la pestaña.
  const pageTexts = bytes => view(`(async () => {
    const { getDocument } = await import('./lib/pdfjs/pdf.mjs');
    await import('./lib/pdfjs/pdf.worker.mjs');
    const task = getDocument({ data: Uint8Array.fromBase64('${Buffer.from(bytes).toString('base64')}'), useWasm: false });
    const pdf = await task.promise, out = [];
    for (let i = 1; i <= pdf.numPages; i++) out.push((await (await pdf.getPage(i)).getTextContent()).items.map(item => item.str).join(' '));
    await task.destroy();
    return out;
  })()`);

  assert.match(await load(), /7 páginas/);

  // 1. Dividir
  await editor("set('split-value', '1–2, 3, 4–7'); await wait(300);");
  assert.equal(await editor("return $('split-parts').children.length"), 3);
  await view.capture('apply-dividir');
  await save();
  const zip = await JSZip.loadAsync(await download('prueba-dividido.zip'));
  const names = Object.keys(zip.files).sort();
  assert.deepEqual(names, ['prueba-01-pag-1-2.pdf', 'prueba-02-pag-3.pdf', 'prueba-03-pag-4-7.pdf']);
  const counts = [];
  for (const name of names) counts.push((await PDFDocument.load(await zip.file(name).async('uint8array'))).getPageCount());
  assert.deepEqual(counts, [2, 1, 4]);
  const third = await PDFDocument.load(await zip.file('prueba-02-pag-3.pdf').async('uint8array'));
  assert.equal(third.getPages()[0].getRotation().angle, 90, 'conserva el giro');
  await editor("set('split-value', '9'); await wait(300);");
  assert.equal(await editor("return $('apply-save').disabled"), true);
  assert.match(await editor("return $('apply-problem').textContent"), /1 al 7/);

  // 2. PDF a imágenes
  await route('#pdf-imagenes');
  await editor("set('image-dpi', '96'); set('apply-range', '1–2'); await wait(300);");
  await view.capture('apply-imagenes');
  await save();
  const images = await JSZip.loadAsync(await download('prueba-imagenes.zip'));
  assert.deepEqual(Object.keys(images.files).sort(), ['prueba-pagina-001.png', 'prueba-pagina-002.png']);
  const png = await images.file('prueba-pagina-001.png').async('uint8array');
  assert.deepEqual([...png.subarray(0, 4)], [137, 80, 78, 71]);
  assert.deepEqual([new DataView(png.buffer, png.byteOffset).getUint32(16), new DataView(png.buffer, png.byteOffset).getUint32(20)], [413, 613]);

  // 3. Marca de agua
  await route('#marca');
  await editor("set('apply-range', ''); set('stamp-text', 'BORRADOR'); await wait(300);");
  await wait(600);
  await view.capture('apply-marca');
  await save();
  let texts = await pageTexts(await download('prueba-marca.pdf'));
  assert.equal(texts.length, 7);
  assert.ok(texts.every(text => text.includes('BORRADOR') && text.includes('ORIGINAL')), 'marca en todas las páginas');
  await editor("set('apply-range', '2'); await wait(300);");
  await save();
  texts = await pageTexts(await download('prueba-marca.pdf'));
  assert.deepEqual(texts.map(text => text.includes('BORRADOR')), [false, true, false, false, false, false, false]);
  await editor("set('stamp-text', 'Hola 😀'); await wait(300);");
  assert.equal(await editor("return $('apply-save').disabled"), true);
  assert.match(await editor("return $('apply-problem').textContent"), /latinas/);

  // 4. Superposición
  await route('#superponer');
  await editor("set('apply-range', ''); await wait(100);");
  assert.equal(await editor("return $('apply-save').disabled"), true, 'sin segundo PDF no se guarda');
  await editor(`${makePdf} pick('overlay-file', 'membrete.pdf', new Uint8Array(await make('MEMBRETE', 1)), 'application/pdf'); await wait(600);`);
  await wait(600);
  await view.capture('apply-superponer');
  await save();
  texts = await pageTexts(await download('prueba-superpuesto.pdf'));
  assert.ok(texts.every(text => text.includes('MEMBRETE') && text.includes('ORIGINAL')), 'membrete en todas las páginas');

  // 5. Firma visual: una firma negra sólida, movida con el teclado, debe verse en la posición esperada.
  await route('#firmar');
  assert.equal(await editor("return $('apply-save').disabled"), true, 'sin firma no se guarda');
  await editor(`const canvas = doc.createElement('canvas'); canvas.width = 200; canvas.height = 100;
    const c = canvas.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 200, 100);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    pick('sign-image', 'firma.png', new Uint8Array(await blob.arrayBuffer()), 'image/png');
    for (let i = 0; i < 100 && $('sign-box').hidden; i++) await wait(50);
    await wait(500);`);
  assert.equal(await editor("return $('sign-box').hidden"), false);
  await editor(`const box = $('sign-box'); box.focus();
    for (let i = 0; i < 5; i++) box.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await wait(100);`);
  await view.capture('apply-firmar');
  const placed = await editor("return $('apply-status').textContent");
  assert.match(placed, /15 % del borde izquierdo y 70 %/);
  await save();
  const signed = await download('prueba-firmado.pdf');
  const dark = await view(`(async () => {
    const { getDocument } = await import('./lib/pdfjs/pdf.mjs');
    await import('./lib/pdfjs/pdf.worker.mjs');
    const task = getDocument({ data: Uint8Array.fromBase64('${Buffer.from(signed).toString('base64')}'), useWasm: false });
    const pdf = await task.promise, page = await pdf.getPage(1), viewport = page.getViewport({ scale: 1 });
    const canvas = document.createElement('canvas'); canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({ canvas, viewport, background: '#ffffff' }).promise;
    const probe = (x, y) => canvas.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data[0];
    await task.destroy();
    return [probe(.15 * 310 + 30, .7 * 460 + 20), probe(10, 10)];
  })()`);
  assert.ok(dark[0] < 40 && dark[1] > 240, `firma en su sitio y resto en blanco: ${dark}`);
  assert.equal((await PDFDocument.load(signed)).getPageCount(), 7);

  console.log('Herramientas PDF nuevas: Dividir, PDF a imágenes, Marca de agua, Superposición y Firma visual, sin conexión y en Chrome real.');
  await close(main.target);
}
