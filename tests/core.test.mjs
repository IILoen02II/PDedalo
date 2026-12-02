import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { inspectZip, readBounded, crc32 } from '../js/zip-check.js';
import { validateFile } from '../js/validation.js';
import { validateCaptureSizes } from '../js/pdf.js';
import { LIMITS as L } from '../js/config.js';
import { T, documentWarnings } from '../js/texts.js';
const require = createRequire(import.meta.url);
const { makeZip, JSZip } = require('../tools/fixture-utils.cjs');
const bytes = async (zip = makeZip()) => zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' });
function mutateEntry(buffer, change) {
  const v = new DataView(buffer);
  for (let p = 0; p < v.byteLength - 46; p++) if (v.getUint32(p, true) === 0x02014b50) { change(v, p, v.getUint32(p + 42, true)); break; }
  return buffer;
}
test('selección: extensión y límite, sin depender de MIME', () => {
  assert.doesNotThrow(() => validateFile({ name: 'á ñ.DOCX', size: 100, type: '' }));
  assert.throws(() => validateFile({ name: 'documento.doc', size: 100 }), { code: 'extension' });
  assert.throws(() => validateFile({ name: 'a.docx', size: L.inputBytes + 1 }), { code: 'inputLimit' });
});
test('avisos: separa los generales de los propios del documento', () => {
  const specific = [T.external(1), T.omitted(2)];
  assert.deepEqual(documentWarnings([T.fontWarning, specific[0], T.paginationWarning, specific[1]]), specific);
});
test('contenedor sintético válido y CRC de todas sus partes', async () => {
  const b = await bytes();
  const entries = inspectZip(b);
  const zip = await JSZip.loadAsync(b);
  const budget = { actual: 0 };
  for (const [name, meta] of entries) if (!meta.directory) assert.equal((await readBounded(zip.file(name), meta, budget)).length, meta.unpacked);
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});
test('archivo no ZIP, OLE sintético y ZIP truncado', async () => {
  assert.throws(() => inspectZip(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0]).buffer), { code: 'notZip' });
  assert.throws(() => inspectZip(new TextEncoder().encode('esto no es un DOCX').buffer), { code: 'notZip' });
  const b = await bytes();
  assert.throws(() => inspectZip(b.slice(0, b.byteLength - 10)), { code: 'zip' });
});
test('rechaza un ZIP genérico', async () => {
  const zip = new JSZip(); zip.file('a.txt', 'texto');
  const b = await bytes(zip);
  assert.throws(() => inspectZip(b), { code: 'structure' });
});
test('cifrado indicado por flags del ZIP', async () => {
  const b = mutateEntry(await bytes(), (v, c, local) => { v.setUint16(c + 8, 1, true); v.setUint16(local + 6, 1, true); });
  assert.throws(() => inspectZip(b), { code: 'encrypted' });
});
test('rechaza tamaños declarados excesivos antes de descomprimir', async () => {
  const b = mutateEntry(await bytes(), (v, c, local) => { v.setUint32(c + 24, L.entryBytes + 1, true); v.setUint32(local + 22, L.entryBytes + 1, true); });
  assert.throws(() => inspectZip(b), { code: 'zipLimit' });
});
test('rechaza discrepancia entre cabecera local y central', async () => {
  const b = mutateEntry(await bytes(), (v, c, local) => { v.setUint32(local + 22, 17, true); });
  assert.throws(() => inspectZip(b), { code: 'zip' });
});
test('detecta contenido alterado mediante CRC real', async () => {
  const b = mutateEntry(await bytes(), (v, c, local) => { const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true); v.setUint8(start, v.getUint8(start) ^ 1); });
  const entries = inspectZip(b), zip = await JSZip.loadAsync(b);
  const [name, meta] = [...entries].find(([, value]) => !value.directory);
  await assert.rejects(readBounded(zip.file(name), meta, { actual: 0 }), { code: 'zip' });
});
test('el flujo cuenta bytes reales y se detiene si superan lo declarado', async () => {
  const b = await bytes(), entries = inspectZip(b), zip = await JSZip.loadAsync(b);
  const [name, meta] = [...entries].find(([, value]) => !value.directory);
  await assert.rejects(readBounded(zip.file(name), { ...meta, unpacked: 1 }, { actual: 0 }), { code: 'zipLimit' });
});
test('límites de captura individual y acumulada', () => {
  assert.doesNotThrow(() => validateCaptureSizes([{ width: 794, height: 1123 }, { width: 1123, height: 794 }]));
  assert.throws(() => validateCaptureSizes([{ width: 794, height: 10000 }]), { code: 'captureLimit' });
  assert.throws(() => validateCaptureSizes(Array.from({ length: 150 }, () => ({ width: 794, height: 1123 }))), { code: 'captureLimit' });
});
function loadPatchedZip() {
  const context = vm.createContext({ setTimeout, clearTimeout, Uint8Array, ArrayBuffer, TextDecoder }, { codeGeneration: { strings: false, wasm: false } });
  context.window = context.self = context;
  assert.equal(context.setImmediate, undefined);
  vm.runInContext(fs.readFileSync(new URL('../lib/jszip/vendor.js', import.meta.url), 'utf8'), context);
  return context;
}
test('JSZip derivado: carga y DEFLATE de un DOCX sin adaptador ni generación dinámica', async () => {
  const context = loadPatchedZip();
  assert.throws(() => vm.runInContext('Function("return 1")()', context), /Code generation/);
  assert.throws(() => vm.runInContext('setImmediate("string callback")', context), /Callback must be a function/);
  const fixture = await makeZip().generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  const zip = await context.JSZip.loadAsync(fixture);
  assert.match(await zip.file('word/document.xml').async('string'), /Documento sintético/);
});
test('polyfill de JSZip: ejecuta funciones con argumentos y rechaza texto explícitamente', async () => {
  const context = loadPatchedZip();
  const result = await vm.runInContext('new Promise(resolve => setImmediate((a, b) => resolve(a + b), 20, 22))', context);
  assert.equal(result, 42);
  assert.throws(() => vm.runInContext('setImmediate("throw 1")', context), { name: 'TypeError', message: 'Callback must be a function' });
});
test('carga UMD con DOM simulado mínimo y API PDF con tamaños mixtos sin código dinámico', () => {
  // DOM mínimo: prueba de detección de APIs y de carga, sin layout ni capturas.
  const document = { createElement: tag => {
    if (tag === 'script') return {}; // Sin onreadystatechange de Internet Explorer.
    assert.equal(tag, 'a');
    return new URL('https://example.invalid/');
  } };
  const context = vm.createContext({ setTimeout, clearTimeout, navigator: {}, document, location: new URL('https://example.invalid/'), atob, btoa, Blob, Uint8Array, ArrayBuffer, TextDecoder, TextEncoder }, { codeGeneration: { strings: false, wasm: false } });
  context.window = context;
  for (const file of ['js/bootstrap.js', 'lib/jszip/vendor.js', 'lib/docx-preview/vendor.js', 'lib/html2canvas/vendor.js', 'lib/jspdf/vendor.js']) vm.runInContext(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context);
  assert.equal(typeof context.docx.renderAsync, 'function');
  assert.equal(typeof context.docx.defaultOptions.h, 'function');
  assert.equal(typeof context.html2canvas, 'function');
  const result = vm.runInContext(`(() => {
    const pdf = new jspdf.jsPDF({ unit: 'pt', format: [595.28, 841.89], orientation: 'portrait', compress: true });
    pdf.addPage([792, 612], 'landscape');
    return { count: pdf.getNumberOfPages(), w: pdf.internal.pageSize.getWidth(), h: pdf.internal.pageSize.getHeight(), blob: pdf.output('blob') };
  })()`, context);
  assert.equal(result.count, 2);
  assert.equal(result.w, 792);
  assert.equal(result.h, 612);
  assert.equal(result.blob.type, 'application/pdf');
  assert.ok(result.blob.size > 100);
});
test('manifest con almacenamiento local, sin hosts, scripts locales e integridad fijada', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url)));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  for (const key of ['host_permissions', 'optional_host_permissions', 'optional_permissions']) assert.equal(manifest[key], undefined);
  assert.deepEqual(manifest.background, { service_worker: 'js/handoff.js', type: 'module' });
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.match(manifest.content_security_policy.extension_pages, /connect-src 'none'/);
  assert.doesNotMatch(manifest.content_security_policy.extension_pages, /unsafe-eval|wasm-unsafe-eval/);
});
