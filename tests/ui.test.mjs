import assert from 'node:assert/strict';
import { test } from 'node:test';
import { T } from '../js/texts.js';

test('vista DOCX: bloqueo, límite del lote, recuperación y segundo documento', async () => {
  const element = () => ({
    classList: {
      values: new Set(),
      toggle(name, enabled) { enabled ? this.values.add(name) : this.remove(name); },
      remove(name) { this.values.delete(name); }
    },
    listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; },
    setAttribute() {}, removeAttribute() {}, replaceChildren() {}, append() {}, click() {}, remove() {}, focus() {},
    contains(target) { return target === this; }
  });
  const nodes = new Map();
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const win = element();
  const rendered = [];
  let cleared = 0, printed = 0, release, failPdf = false, failClick = false;
  let failedUrl, anchorRemoved = false;
  const downloads = [];
  get('preview').contentWindow = { engine: {
    clear() { cleared++; },
    async render(buffer) {
      const id = new Uint8Array(buffer)[0];
      rendered.push(id);
      if (id === 0) throw { code: 'zip' };
      if (id === 1) await new Promise(resolve => { release = resolve; });
      return { count: 1, warnings: [] };
    },
    async pdf() {
      if (failPdf) throw { code: 'captureError' };
      return new Blob([`PDF simulado ${rendered.at(-1)}`]);
    },
    async print() { printed++; }
  } };
  globalThis.window = win;
  globalThis.document = { getElementById: get, querySelectorAll: () => [], addEventListener() {}, createElement: tag => ({
    ...element(),
    click() {
      if (tag !== 'a') return;
      if (failClick) { failedUrl = this.href; throw new Error('Fallo simulado al iniciar descarga'); }
      downloads.push({ name: this.download, url: this.href });
    },
    remove() { if (tag === 'a') anchorRemoved = true; }
  }), body: element() };
  const file = id => new File([Uint8Array.of(id)], id === 2 ? 'caso-2 con ñ.DOCX' : `caso-${id}.docx`);
  const pick = (...files) => { get('file').files = files; get('file').listeners.change(); };
  const drop = (...files) => {
    let prevented = false;
    win.listeners.drop({ target: get('drop-zone'), dataTransfer: { files }, preventDefault() { prevented = true; } });
    assert.ok(prevented);
  };
  try {
    await import('../js/ui.js');
    assert.equal(get('preview-panel').hidden, true);
    pick(file(1));
    assert.equal(get('file-info').textContent, 'caso-1.docx · 1 B');
    const first = get('render').listeners.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(get('file').disabled && get('print').disabled && get('download').disabled);
    assert.equal(get('progress').hidden, false);
    assert.equal(get('preview-panel').hidden, true);
    drop(file(2));
    release();
    await first;
    assert.equal(get('download').disabled, false);
    assert.equal(get('preview-panel').hidden, false);
    await get('download').listeners.click();
    assert.equal(get('status').textContent, T.done);
    assert.equal(downloads[0].name, 'caso-1.pdf');
    assert.equal(await (await fetch(downloads[0].url)).text(), 'PDF simulado 1');
    await get('print').listeners.click();
    assert.equal(printed, 1);
    const before = cleared;
    const zone = get('drop-zone');
    const highlight = () => zone.classList.values.has('is-dragging');
    const dragover = () => win.listeners.dragover({ target: zone, dataTransfer: { types: ['Files'] }, preventDefault() {} });
    dragover();
    assert.ok(highlight());
    win.listeners.dragleave({ relatedTarget: null });
    assert.ok(!highlight());
    dragover();
    drop(...Array.from({ length: 21 }, (_, i) => file(i + 2)));
    assert.ok(!highlight());
    assert.match(get('status').textContent, /hasta 20 archivos/);
    assert.equal(cleared, before);
    assert.match(get('file-info').textContent, /caso-1\.docx/);
    assert.equal(get('download').disabled, false);
    assert.deepEqual(rendered, [1]);
    drop(file(2), file(3));
    assert.equal(get('docx-batch').hidden, false);
    assert.equal(get('docx-open-batch').hidden, true);
    assert.equal(get('preview-panel').hidden, true);
    assert.match(get('status').textContent, /2 archivos listos/);
    assert.ok(get('download').disabled);
    // Un elemento suelto se añade al lote incluso si llegó en otra selección.
    pick(file(4));
    assert.match(get('status').textContent, /3 archivos listos/);
    get('remove-file').listeners.click();
    pick(file(0));
    await assert.rejects(fetch(downloads[0].url));
    await get('render').listeners.click();
    assert.equal(get('status').textContent, T.zip);
    assert.ok(get('download').disabled);
    assert.equal(get('preview-panel').hidden, true);
    drop(file(2));
    assert.equal(get('file-info').textContent, 'caso-2 con ñ.DOCX · 1 B');
    await get('render').listeners.click();
    assert.equal(get('download').disabled, false);
    assert.deepEqual(rendered, [1, 0, 2]);
    failPdf = true;
    await get('download').listeners.click();
    assert.equal(get('status').textContent, T.captureError);
    assert.equal(get('download').disabled, false);
    assert.equal(downloads.length, 1);
    failPdf = false;
    failClick = true;
    anchorRemoved = false;
    await get('download').listeners.click();
    assert.equal(get('status').textContent, T.captureError);
    assert.ok(anchorRemoved && failedUrl);
    await assert.rejects(fetch(failedUrl));
    failClick = false;
    await get('download').listeners.click();
    assert.equal(downloads[1].name, 'caso-2 con ñ.pdf');
    assert.equal(await (await fetch(downloads[1].url)).text(), 'PDF simulado 2');
    get('remove-file').listeners.click();
    assert.equal(get('preview-panel').hidden, true);
    assert.equal(get('status').textContent, T.idle);
    assert.ok(get('download').disabled && get('print').disabled);
    win.listeners.pagehide();
    await assert.rejects(fetch(downloads[1].url));
  } finally {
    win.listeners.pagehide?.();
    delete globalThis.window;
    delete globalThis.document;
  }
});
