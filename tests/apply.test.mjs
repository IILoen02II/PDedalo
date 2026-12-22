import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { imageName, imagePlan, overlayLayout, overlayPairs, partName, placeStamp, readStampOptions,
  signatureRect, clampPlacement, splitGroups, trimBounds } from '../js/apply-logic.js';
import { overlayPdf, signPdf, splitPdf, unsupportedImages, watermarkPdf, pageGeometry } from '../js/apply-pdf.js';
import { fromVisiblePoint } from '../js/pdf-operations.js';
import { savePageCopy } from '../js/page-order.js';
const { syntheticPng } = createRequire(import.meta.url)('../tools/fixture-utils.cjs');
// pdf-lib se carga en el mismo contexto que el código (como en el navegador): los arrays comparten Array.
vm.runInThisContext(readFileSync(new URL('../lib/pdf-lib/vendor.js', import.meta.url), 'utf8'));
const PDFLib = globalThis.PDFLib;
const { PDFDocument, degrees, StandardFonts } = PDFLib;

async function sample(pages = 4, size = [300, 400]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let n = 1; n <= pages; n++) { const page = pdf.addPage(); page.setSize(size[0], size[1]); page.drawText(`CONTENIDO-PAGINA-${n}`, { x: 20, y: 200, size: 12, font }); }
  return pdf;
}
const hex = value => Buffer.from(value).toString('hex').toUpperCase();
// Texto de todos los flujos del archivo (pdf-lib guarda el contenido comprimido y el texto en hexadecimal).
async function allStreams(bytes) {
  const pdf = await PDFDocument.load(bytes);
  let out = '';
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (object instanceof PDFLib.PDFRawStream) out += Buffer.from(PDFLib.decodePDFRawStream(object).decode()).toString('latin1') + '\n';
  }
  return out;
}
async function pageStreams(pdf, index) {
  const contents = pdf.getPages()[index].node.Contents();
  const list = contents instanceof PDFLib.PDFArray ? contents.asArray() : [contents];
  return list.map(item => {
    const stream = pdf.context.lookup(item);
    const data = stream instanceof PDFLib.PDFRawStream ? PDFLib.decodePDFRawStream(stream).decode() : stream.getContents();
    return Buffer.from(data).toString('latin1');
  }).join('\n');
}

test('dividir: rangos, cada N páginas y cada página', () => {
  assert.deepEqual(splitGroups('ranges', '1–3, 4–7, 8', 8), [[0, 1, 2], [3, 4, 5, 6], [7]]);
  assert.deepEqual(splitGroups('every', '3', 7), [[0, 1, 2], [3, 4, 5], [6]]);
  assert.deepEqual(splitGroups('every', '10', 4), [[0, 1, 2, 3]]);
  assert.deepEqual(splitGroups('each', '', 3), [[0], [1], [2]]);
  for (const value of ['', '1,,3', '0', '9', '4–2']) assert.throws(() => splitGroups('ranges', value, 8), Error);
  for (const value of ['0', '', 'x', '2.5', '-1']) assert.throws(() => splitGroups('every', value, 8), Error);
  assert.equal(partName('informe', [0, 1, 2], 0, 12), 'informe-01-pag-1-3.pdf');
  assert.equal(partName('informe', [2, 5], 11, 12), 'informe-12-pag-3_6.pdf');
});

test('dividir: cada archivo trae sus páginas, conserva el giro y no arrastra páginas enlazadas', async () => {
  const pdf = await sample(3);
  pdf.getPages()[0].setRotation(degrees(90));
  // Un enlace de la página 1 apunta a la página 2: copyPages arrastraría esa página entera.
  const link = pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], Border: [0, 0, 0],
    Dest: [pdf.getPages()[1].ref, 'Fit'] });
  pdf.getPages()[0].node.set(PDFLib.PDFName.of('Annots'), pdf.context.obj([pdf.context.register(link)]));
  const loaded = await PDFDocument.load(await pdf.save({ useObjectStreams: false }));
  const bytes = await splitPdf(loaded, [0], PDFLib);
  const out = await PDFDocument.load(bytes);
  assert.equal(out.getPageCount(), 1);
  assert.equal(out.getPages()[0].getRotation().angle, 90);
  const streams = await allStreams(bytes);
  assert.ok(streams.includes(hex('CONTENIDO-PAGINA-1')));
  assert.ok(!streams.includes(hex('CONTENIDO-PAGINA-2')), 'la página enlazada no debe quedar en el archivo');
  assert.ok(!streams.includes(hex('CONTENIDO-PAGINA-3')));
  const pagesLeft = [...out.context.enumerateIndirectObjects()].filter(([, object]) =>
    object.get?.(PDFLib.PDFName.of('Type')) === PDFLib.PDFName.of('Page'));
  assert.equal(pagesLeft.length, 1);
});

// Página 1 enlazada con la 2, y un formulario cuyo campo padre reúne datos de las páginas 1 y 3.
async function linkedSample() {
  const pdf = await sample(3);
  const pages = pdf.getPages();
  const link = pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], Dest: [pages[1].ref, 'Fit'] });
  pages[0].node.set(PDFLib.PDFName.of('Annots'), pdf.context.obj([pdf.context.register(link)]));
  for (const [name, value, page] of [['datos.nombre', 'VISIBLE-1', 0], ['datos.clave', 'SECRETO-3', 2]]) {
    const field = pdf.getForm().createTextField(name);
    field.setText(value);
    field.addToPage(pages[page], { x: 20, y: 20, width: 90, height: 20 });
  }
  return PDFDocument.load(await pdf.save());
}
// Flujos decodificados y objetos: aquí aparecería tanto el texto dibujado como el valor de un campo.
async function everything(bytes) {
  const pdf = await PDFDocument.load(bytes);
  return await allStreams(bytes) + [...pdf.context.enumerateIndirectObjects()]
    .filter(([, object]) => !(object instanceof PDFLib.PDFRawStream)).map(([, object]) => object.toString()).join('\n');
}
const utf16 = value => Buffer.from(value, 'utf16le').swap16().toString('hex').toUpperCase();
const holds = (content, value) => [value, hex(value), utf16(value)].some(form => content.includes(form));

test('extraer, organizar, numerar y dividir: el archivo no conserva texto ni datos de las páginas excluidas', async () => {
  const pdf = await linkedSample();
  const original = await everything(await pdf.save());
  assert.ok(['CONTENIDO-PAGINA-2', 'SECRETO-3'].every(value => holds(original, value)), 'la muestra contiene lo que se busca');
  const outputs = {
    copia: await savePageCopy(pdf, [{ index: 0, rotation: 90 }], PDFLib),
    numerada: await savePageCopy(pdf, [{ index: 0, rotation: 0 }], PDFLib, { position: 'center', start: 7 }),
    dividida: await splitPdf(pdf, [0], PDFLib)
  };
  for (const [name, bytes] of Object.entries(outputs)) {
    const content = await everything(bytes);
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1, name);
    for (const value of ['CONTENIDO-PAGINA-1', 'VISIBLE-1']) assert.ok(holds(content, value), `${name} conserva ${value}`);
    for (const value of ['CONTENIDO-PAGINA-2', 'CONTENIDO-PAGINA-3', 'SECRETO-3']) assert.ok(!holds(content, value), `${name} arrastra ${value}`);
  }
  assert.ok(holds(await everything(outputs.numerada), '7'));
});

test('organizar: conserva todo el contenido de las páginas elegidas y no deja duplicados ocultos', async () => {
  const bytes = await savePageCopy(await linkedSample(), [2, 1, 0].map(index => ({ index, rotation: 0 })), PDFLib);
  const content = await everything(bytes);
  for (const value of ['CONTENIDO-PAGINA-1', 'CONTENIDO-PAGINA-2', 'CONTENIDO-PAGINA-3', 'VISIBLE-1', 'SECRETO-3']) assert.ok(holds(content, value), value);
  const copy = await PDFDocument.load(bytes);
  const pages = [...copy.context.enumerateIndirectObjects()].filter(([, object]) =>
    object.get?.(PDFLib.PDFName.of('Type')) === PDFLib.PDFName.of('Page'));
  assert.equal(pages.length, 3);
});

test('PDF a imágenes: el plan comprueba los límites antes de empezar y nombra la página', () => {
  const plan = imagePlan([{ width: 612, height: 792 }], 150);
  assert.deepEqual([plan[0].width, plan[0].height], [1275, 1650]);
  assert.throws(() => imagePlan([{ width: 612, height: 792 }, { width: 3000, height: 3000 }], 300), /página 2/);
  assert.throws(() => imagePlan([{ width: 612, height: 792 }], 200), Error);
  assert.throws(() => imagePlan(Array.from({ length: 200 }, () => ({ width: 612, height: 792 })), 300), /suman/);
  assert.equal(imageName('doc', 0, 12, 'png'), 'doc-pagina-001.png');
});

test('PDF a imágenes: detecta imágenes que PDF.js no puede decodificar', async () => {
  const pdf = await sample(1);
  const { context } = pdf;
  for (const filter of ['JPXDecode', 'JBIG2Decode', 'CCITTFaxDecode', 'DCTDecode']) {
    context.register(context.stream(new Uint8Array(4), { Type: 'XObject', Subtype: 'Image', Width: 2, Height: 2, Filter: filter }));
  }
  assert.deepEqual(unsupportedImages(pdf, PDFLib).sort(), ['CCITTFaxDecode', 'JBIG2Decode', 'JPXDecode']);
});

test('marca de agua: la caja girada cabe en la página y respeta el centro y las esquinas', () => {
  const page = { width: 300, height: 400 };
  for (const angle of [-90, -45, 0, 45, 90]) for (const position of ['center', 'tl', 'tr', 'bl', 'br']) {
    const stamp = placeStamp(page, 5, { size: 1, angle, position });
    assert.ok(stamp.centerX - stamp.boxWidth / 2 >= -1e-6 && stamp.centerX + stamp.boxWidth / 2 <= 300 + 1e-6, `${angle} ${position} x`);
    assert.ok(stamp.centerY - stamp.boxHeight / 2 >= -1e-6 && stamp.centerY + stamp.boxHeight / 2 <= 400 + 1e-6, `${angle} ${position} y`);
  }
  const centered = placeStamp(page, 4, { size: .5, angle: 0, position: 'center' });
  assert.deepEqual([centered.x, centered.y, centered.width, centered.height], [75, 175, 150, 37.5].map((v, i) => i === 1 ? 400 / 2 - 37.5 / 2 : v));
  assert.throws(() => readStampOptions({ kind: 'text', text: ' ', opacity: 25, angle: 45, size: 60, position: 'center', color: 'gray' }), /texto/);
  assert.throws(() => readStampOptions({ kind: 'text', text: 'X', opacity: 1, angle: 45, size: 60, position: 'center', color: 'gray' }), /opacidad/);
  for (const text of ['Hola 😀', 'línea\nuno', '日本語']) {
    assert.throws(() => readStampOptions({ kind: 'text', text, opacity: 25, angle: 45, size: 60, position: 'center', color: 'gray' }), /latinas/);
  }
  assert.equal(readStampOptions({ kind: 'text', text: 'Confidencial – 2025 € «ñ»', opacity: 25, angle: 45, size: 60, position: 'center', color: 'gray' }).text, 'Confidencial – 2025 € «ñ»');
  assert.equal(readStampOptions({ kind: 'text', text: ' BORRADOR ', opacity: 25, angle: 45, size: 60, position: 'center', color: 'gray' }).text, 'BORRADOR');
});

test('marca de agua: solo cambia las páginas elegidas, en un PDF girado y con recorte', async () => {
  const pdf = await sample(3);
  pdf.getPages()[1].setRotation(degrees(90));
  pdf.getPages()[2].setCropBox(20, 30, 200, 300);
    const options = readStampOptions({ kind: 'text', text: 'BORRADOR', opacity: 30, angle: 45, size: 60, position: 'center', color: 'red' });
  await watermarkPdf(pdf, [1, 2], options, PDFLib);
  const saved = await PDFDocument.load(await pdf.save());
  assert.ok(!(await pageStreams(saved, 0)).includes(hex('BORRADOR')));
  assert.ok((await pageStreams(saved, 1)).includes(hex('BORRADOR')));
  assert.ok((await pageStreams(saved, 2)).includes(hex('BORRADOR')));
  await assert.rejects(watermarkPdf(pdf, [0], { ...options, text: 'Hola 😀' }, PDFLib), /latinas/);
});

test('superposición: parejas de páginas y diseño con los 16 giros', () => {
  assert.deepEqual(overlayPairs([0, 1, 2, 3], 2, true), [0, 1, 2, 3].map(page => ({ page, source: 0 })));
  assert.deepEqual(overlayPairs([0, 1, 2, 3], 2, false), [{ page: 0, source: 0 }, { page: 1, source: 1 }]);
  const base = { width: 300, height: 400 };
  for (const baseRotation of [0, 90, 180, 270]) for (const overlayRotation of [0, 90, 180, 270]) {
    const sideways = overlayRotation % 180 === 90;
    const overlay = sideways ? { width: 150, height: 100 } : { width: 100, height: 150 };
    const layout = overlayLayout(base, baseRotation, overlay, overlayRotation);
    // Las cuatro esquinas del objeto (sin girar) deben caer dentro de la página visible.
    const form = sideways ? [150, 100] : [100, 150];
    const fw = form[1], fh = form[0];
    const angle = -overlayRotation * Math.PI / 180;
    const pts = [[0, 0], [fh, 0], [0, fw], [fh, fw]].map(([x, y]) => [
      layout.x + layout.scale * (x * Math.cos(angle) - y * Math.sin(angle)),
      layout.y + layout.scale * (x * Math.sin(angle) + y * Math.cos(angle))]);
    for (const [x, y] of pts) assert.ok(x >= -1e-6 && x <= 300 + 1e-6 && y >= -1e-6 && y <= 400 + 1e-6, `${baseRotation}/${overlayRotation}`);
    assert.equal(layout.angle, ((baseRotation - overlayRotation) % 360 + 360) % 360);
  }
});

test('superposición: pone la capa encima o debajo del contenido y avisa de las páginas vacías', async () => {
  const base = await sample(2), source = await sample(1);
  const pairs = overlayPairs([0, 1], 1, true);
  const result = await overlayPdf(base, source, pairs, { opacity: 1, under: false }, PDFLib);
  assert.equal(result.empty, 0);
  const savedBase = await PDFDocument.load(await base.save());
  for (const index of [0, 1]) assert.ok((await pageStreams(savedBase, index)).includes(' Do'));
  const under = await PDFDocument.load(await (await sample(1)).save());
  await overlayPdf(under, source, [{ page: 0, source: 0 }], { opacity: 1, under: true }, PDFLib);
  const saved = await PDFDocument.load(await under.save());
  const joined = await pageStreams(saved, 0);
  assert.ok(joined.indexOf(' Do') > -1 && joined.indexOf(' Do') < joined.indexOf(hex('CONTENIDO-PAGINA-1')), 'la capa nueva va primero');
});

test('firma visual: recorte, límites y posición a los cuatro giros', async () => {
  const data = new Uint8ClampedArray(10 * 10 * 4);
  assert.equal(trimBounds(data, 10, 10), null);
  data[(3 * 10 + 2) * 4 + 3] = 255; data[(6 * 10 + 7) * 4 + 3] = 255;
  assert.deepEqual(trimBounds(data, 10, 10), { x: 2, y: 3, width: 6, height: 4 });
  const page = { width: 300, height: 400 };
  assert.deepEqual(clampPlacement({ x: .95, y: .99, width: .5 }, 3, page), { width: .5, x: .5, y: 1 - .5 * 300 / 3 / 400 });
  assert.ok(clampPlacement({ x: -1, y: -1, width: 9 }, 3, page).width <= .8);
  const rect = signatureRect({ x: .1, y: .1, width: .3 }, 3, page);
  assert.deepEqual([rect.x, rect.width, rect.height], [30, 90, 30]);
  assert.equal(rect.y, 400 - 40 - 30);
  const pdf = await sample(1);
  for (const [index, rotation] of [0, 90, 180, 270].entries()) {
    const target = index === 0 ? pdf.getPages()[0] : (() => { const added = pdf.addPage(); added.setSize(300, 400); return added; })();
    target.setRotation(degrees(rotation));
    await signPdf(pdf, index, { bytes: syntheticPng(), type: 'image/png' }, { x: .1, y: .1, width: .3 }, PDFLib);
    const geometry = pageGeometry(target);
    assert.equal(geometry.rotation, rotation);
    assert.ok(fromVisiblePoint(geometry.box, rotation, 0, 0));
  }
  await PDFDocument.load(await pdf.save());
});
