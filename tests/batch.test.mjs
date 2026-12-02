import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runBatch, selectionProblem } from '../js/batch-runner.js';
import { buildExtension } from '../tools/build-extension.mjs';
import { inspectZip } from '../js/zip-check.js';
const { JSZip } = createRequire(import.meta.url)('../tools/fixture-utils.cjs');
const fixture = name => readFile(new URL(`./fixtures/${name}-sintetico.docx`, import.meta.url));
const options = controller => ({ createZip: () => new JSZip(), signal: controller.signal });

test('lote secuencial: dañado y recorte no impiden archivar dos PDF con nombres duplicados', async () => {
  const [valid, damaged, long] = await Promise.all(['01-simple', '08-danado', '04-largo-sin-saltos'].map(fixture));
  const files = [new File([valid], 'Informe ñ.docx'), new File([damaged], 'dañado.docx'),
    new File([long], 'largo.docx'), new File([valid], 'Informe ñ.docx')];
  const errors = [];
  let active = false, overflow, clears = 0;
  const result = await runBatch(files, {
    ...options(new AbortController()),
    engine: {
      async render(buffer) {
        assert.equal(active, false);
        active = true;
        overflow = buffer.byteLength === long.length;
        inspectZip(buffer);
      },
      async pdf() {
        assert.equal(active, true);
        if (overflow) throw Object.assign(new Error(), { code: 'captureOverflow' });
        return new Blob(['%PDF-test']);
      },
      clear() { active = false; clears++; }
    },
    update(_, stage, reason) { if (stage === 'failed') errors.push(reason); }
  });
  assert.equal(clears, files.length);
  assert.equal(errors.length, 2);
  assert.equal(errors[1], 'captureOverflow');
  const archive = await JSZip.loadAsync(await result.archive.arrayBuffer(), { checkCRC32: true });
  assert.equal(result.successful, 2);
  assert.deepEqual(Object.keys(archive.files), ['Informe ñ.pdf', 'Informe ñ (2).pdf']);
});

test('avisos del lote: se asocian al archivo aunque falle el PDF y admite motores sin resultado', async () => {
  const files = [1, 2, 3].map(n => new File(['docx'], `${n}.docx`));
  const warnings = [], failed = [];
  let current = -1;
  const result = await runBatch(files, {
    ...options(new AbortController()),
    engine: {
      async render() {
        current++;
        return [{ count: 1, warnings: ['primero'] }, { count: 1, warnings: ['segundo'] }, undefined][current];
      },
      async pdf() {
        if (current === 1) throw Object.assign(new Error(), { code: 'captureOverflow' });
        return new Blob(['PDF']);
      },
      clear() {}
    },
    warn(index, messages) { warnings.push([index, messages]); },
    update(index, stage, code) { if (stage === 'failed') failed.push([index, code]); }
  });
  assert.deepEqual(warnings, [[0, ['primero']], [1, ['segundo']], [2, []]]);
  assert.deepEqual(failed, [[1, 'captureOverflow']]);
  assert.equal(result.successful, 2);
});

test('cancelar libera el documento actual, no inicia el siguiente y permite otro lote', async () => {
  const controller = new AbortController();
  const files = [new File(['docx'], 'primero.docx'), new File(['docx'], 'segundo.docx')];
  let reads = 0, clears = 0;
  const engine = {
    async render() { reads++; },
    async pdf(progress) { progress(1, 2); return new Blob(['PDF']); },
    clear() { clears++; }
  };
  const result = await runBatch(files, {
    ...options(controller), engine,
    update(_, stage) { if (stage === 'capturing') controller.abort(); }
  });
  assert.equal(result, null);
  assert.equal(reads, 1);
  assert.equal(clears, 1);
  assert.equal((await runBatch(files, { ...options(new AbortController()), engine })).successful, 2);
});

test('límites de selección y de PDF: omite el exceso y admite un PDF posterior que sí cabe', async () => {
  const files = [1, 2, 3].map(n => new File(['DOCX'], `${n}.docx`));
  assert.equal(selectionProblem(files, { files: 2, inputBytes: 100 }), 'countLimit');
  assert.equal(selectionProblem(files, { files: 3, inputBytes: 11 }), 'totalInputLimit');
  assert.equal(selectionProblem(files, { files: 3, inputBytes: 12 }), null);
  let n = 0;
  const failed = [];
  const result = await runBatch(files, {
    ...options(new AbortController()), limits: { files: 3, inputBytes: 12, pdfBytes: 5 },
    engine: { async render() {}, async pdf() { return new Blob(['x'.repeat([3, 4, 2][n++])]); }, clear() {} },
    update(index, stage, reason) { if (stage === 'failed') failed.push([index, reason]); }
  });
  assert.deepEqual(failed, [[1, 'totalPdfLimit']]);
  const zip = await JSZip.loadAsync(await result.archive.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files), ['1.pdf', '3.pdf']);
});

test('ambas compilaciones incluyen el lote y funcionan con el manifiesto local', async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), 'pdedalo-build-test-'));
  try {
    const [dist, dev] = await Promise.all(['distribution', 'development'].map(mode => buildExtension(parent, mode)));
    const manifest = async dir => JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'));
    assert.equal((await manifest(dist)).name, 'PDedalo');
    assert.equal((await manifest(dev)).name, 'PDedalo (desarrollo)');
    for (const dir of [dist, dev]) {
      const definition = await manifest(dir);
      assert.equal(definition.action.default_title, 'PDedalo');
      assert.deepEqual(definition.permissions, ['storage']);
      assert.equal(definition.host_permissions, undefined);
      assert.match(definition.content_security_policy.extension_pages, /connect-src 'none';/);
      assert.deepEqual(definition.background, { service_worker: 'js/handoff.js', type: 'module' });
      await access(path.join(dir, 'batch/batch.html'));
      await assert.rejects(access(path.join(dir, 'pro')), { code: 'ENOENT' });
      await assert.rejects(access(path.join(dir, 'js/license-client.js')), { code: 'ENOENT' });
      await assert.rejects(access(path.join(dir, 'dev')), { code: 'ENOENT' });
      await assert.rejects(access(path.join(dir, 'tools')), { code: 'ENOENT' });
      await assert.rejects(access(path.join(dir, 'README.md')), { code: 'ENOENT' });
      assert.match(await readFile(path.join(dir, 'tool.html'), 'utf8'), /href="batch\/batch\.html"/);
      assert.deepEqual(definition.icons, definition.action.default_icon);
      for (const size of [16, 32, 48, 128]) {
        const bytes = await readFile(path.join(dir, definition.icons[size]));
        assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
        assert.equal(bytes.readUInt32BE(16), size);
        assert.equal(bytes.readUInt32BE(20), size);
      }
      for (const file of ['space-grotesk.woff2', 'space-mono.woff2', 'space-mono-bold.woff2',
        'spacegrotesk-OFL.txt', 'spacemono-OFL.txt', 'identity.css']) {
        await access(path.join(dir, 'assets', file));
      }
    }
  } finally { await rm(parent, { recursive: true, force: true }); }
});
