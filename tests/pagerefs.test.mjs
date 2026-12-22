import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { planPageRefs, pageLabels, pageRefTarget, formatPageNumber } from '../js/docx-pagerefs.js';
const { JSZip } = createRequire(import.meta.url)('../tools/fixture-utils.cjs');

const field = (instr, result) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve">${instr}</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${result}<w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const results = xml => [...xml.matchAll(/PAGEREF (\S+)[\s\S]*?fldCharType="separate"\/><\/w:r>([\s\S]*?)<w:r><w:fldChar w:fldCharType="end"/g)]
  .map(m => `${m[1]}=${[...m[2].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(t => t[1]).join('')}`);

test('pagerefs: destino y modificadores admitidos', () => {
  assert.equal(pageRefTarget(' PAGEREF _Toc1 \\h '), '_Toc1');
  assert.equal(pageRefTarget(' PAGEREF "Mi marca" \\h \\* MERGEFORMAT '), 'Mi marca');
  assert.equal(pageRefTarget(' PAGEREF _Toc1 \\p '), null);
  assert.equal(pageRefTarget(' PAGEREF _Toc1 \\* roman '), null);
  assert.equal(pageRefTarget(' REF _Toc1 \\h '), null);
});

test('pagerefs: formatos de número de página de Word', () => {
  assert.deepEqual([1, 4, 9, 14, 1999].map(n => formatPageNumber(n, 'lowerRoman')), ['i', 'iv', 'ix', 'xiv', 'mcmxcix']);
  assert.equal(formatPageNumber(3, 'upperRoman'), 'III');
  assert.deepEqual([1, 26, 27, 53].map(n => formatPageNumber(n, 'upperLetter')), ['A', 'Z', 'AA', 'AAA']);
  assert.equal(formatPageNumber(7, 'decimalZero'), '07');
  assert.equal(formatPageNumber(7, 'chineseCounting'), null);
});

test('pagerefs: número impreso por hoja con reinicios de sección', () => {
  const sections = [{ start: null, fmt: 'decimal' }, { start: 1, fmt: 'lowerRoman' }, { start: 1, fmt: 'decimal' }, { start: null, fmt: 'decimal' }];
  assert.deepEqual(pageLabels(sections, [0, 1, 3, 5], 7), ['1', 'i', 'ii', '1', '2', '3', '4']);
  assert.equal(pageLabels(sections, [0, 1, null, 5], 7), null, 'sin la hoja de una sección no se adivina');
  assert.equal(pageLabels(sections, [0, 3, 1, 5], 7), null, 'secciones fuera de orden');
});

test('pagerefs: documento sin PAGEREF no se toca', () => {
  assert.equal(planPageRefs(`<w:body><w:p>${field(' PAGE ', '<w:r><w:t>1</w:t></w:r>')}</w:p></w:body>`), null);
});

test('pagerefs: marca destinos y secciones, y rellena solo los PAGEREF resueltos', () => {
  const xml = '<w:body>' +
    `<w:p><w:pPr><w:sectPr><w:pgSz w:w="1" w:h="1"/></w:sectPr></w:pPr></w:p>` +
    `<w:p>${field(' PAGEREF _Toc1 \\h ', '<w:r><w:rPr><w:b/></w:rPr><w:t>9</w:t></w:r><w:r><w:t>9</w:t></w:r>')}</w:p>` +
    `<w:p>${field(' PAGEREF Perdida \\h ', '<w:r><w:t>5</w:t></w:r>')}</w:p>` +
    `<w:p>${field(' PAGEREF _Toc2 ', '')}</w:p>` +
    `<w:p><w:pPr><w:pStyle w:val="T"/></w:pPr><w:bookmarkStart w:id="3" w:name="_Toc1"/><w:r><w:t>Uno</w:t></w:r><w:bookmarkEnd w:id="3"/></w:p>` +
    `<w:p><w:bookmarkStart w:id="4" w:name="_Toc2"/><w:bookmarkEnd w:id="4"/></w:p>` +
    '<w:sectPr><w:pgNumType w:start="5"/></w:sectPr></w:body>';
  const plan = planPageRefs(xml);
  assert.deepEqual(plan.markers, ['PDedaloRef1', 'PDedaloRef2', 'PDedaloSec1']);
  // Los marcadores nuevos usan identificadores libres y van tras el w:pPr.
  assert.match(plan.xml, /<w:bookmarkStart w:id="3" w:name="_Toc1"\/><w:bookmarkStart w:id="5" w:name="PDedaloRef1"\/><w:bookmarkEnd w:id="5"\/>/);
  assert.match(plan.xml, /<\/w:sectPr><\/w:pPr><\/w:p><w:p><w:bookmarkStart w:id="7" w:name="PDedaloSec1"\/>/);
  const pages = { PDedaloRef1: 2, PDedaloRef2: 3, PDedaloSec1: 1 };
  const { xml: out, updated } = plan.finish(name => pages[name] ?? null, 4);
  assert.equal(updated, 2);
  // Hoja 0: sección 1 → «1». Desde la hoja 1 la sección 2 empieza en 5.
  assert.deepEqual(results(out), ['_Toc1=6', 'Perdida=5', '_Toc2=7']);
  assert.match(out, /<w:rPr><w:b\/><\/w:rPr><w:t>6<\/w:t><\/w:r><w:r><w:t><\/w:t>/, 'conserva el formato de la primera ejecución');
  assert.doesNotMatch(out, /PDedalo/, 'el resultado parte del XML original, sin marcadores');
  // Sin la hoja de la sección no se cambia nada.
  assert.deepEqual(plan.finish(name => name === 'PDedaloSec1' ? null : pages[name], 4), { xml, updated: 0 });
});

test('pagerefs: el sintético 19 marca sus tres secciones y tres destinos', async () => {
  const zip = await JSZip.loadAsync(await readFile(new URL('./fixtures/19-indice-desfasado-sintetico.docx', import.meta.url)));
  const xml = await zip.file('word/document.xml').async('string');
  const plan = planPageRefs(xml);
  assert.deepEqual(plan.markers, ['PDedaloRef1', 'PDedaloRef2', 'PDedaloRef3', 'PDedaloSec1', 'PDedaloSec2']);
  // Hojas medidas en LibreOffice: portada, índice, prólogo, capítulo uno, capítulo dos.
  const pages = { PDedaloRef1: 2, PDedaloRef2: 3, PDedaloRef3: 4, PDedaloSec1: 1, PDedaloSec2: 3 };
  const { xml: out, updated } = plan.finish(name => pages[name], 5);
  assert.equal(updated, 4);
  assert.deepEqual(results(out), ['_Toc300=ii', '_Toc100=1', '_Toc200=2', '_Toc200=2']);
});
