import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { normalizeDocumentXml, normalizeDocx } from '../js/docx-normalize.js';
const { JSZip } = createRequire(import.meta.url)('../tools/fixture-utils.cjs');

const run = (instr, inner = '<w:r><w:t>Entrada</w:t></w:r>') =>
  `<w:p><w:r><w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve">${instr}</w:instrText><w:fldChar w:fldCharType="separate"/></w:r>${inner}<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;
const fieldMarkers = xml => (xml.match(/<w:fldChar|<w:instrText/g) ?? []).length;

test('normalizar: índice TOC con \\t queda como texto y conserva hipervínculos y campos internos', () => {
  const pageRef = run(' PAGEREF _Toc1 \\h ', '<w:r><w:t>3</w:t></w:r>');
  const toc = run(' TOC \\h \\u \\z \\t &quot;Heading 1,1,&quot;', `<w:hyperlink w:anchor="_Toc1"><w:r><w:t>Capítulo</w:t></w:r></w:hyperlink>${pageRef}`);
  const { xml, applied } = normalizeDocumentXml(toc + run(' PAGE '));
  assert.deepEqual(applied, { staticToc: 1, rowHeights: 0 });
  assert.match(xml, /<w:hyperlink w:anchor="_Toc1"><w:r><w:t>Capítulo<\/w:t>/);
  assert.match(xml, /PAGEREF _Toc1/);
  assert.match(xml, / PAGE </);
  assert.equal(fieldMarkers(xml), 2 * 4);
});

test('normalizar: índice TOC sin \\t y documentos sin índice no cambian', () => {
  const word = run(' TOC \\o "1-3" \\h \\z \\u ');
  assert.deepEqual(normalizeDocumentXml(word), { xml: word, applied: { staticToc: 0, rowHeights: 0 } });
});

const styles = '<w:styles><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:tblPr><w:tblCellMar><w:top w:w="100.0" w:type="dxa"/><w:bottom w:w="100.0" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
  '<w:style w:type="table" w:styleId="Propia"><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblCellMar><w:top w:w="20" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblStylePr w:type="firstRow"><w:tblPr><w:tblCellMar><w:top w:w="999" w:type="dxa"/></w:tblCellMar></w:tblPr></w:tblStylePr></w:style></w:styles>';
const cell = (mar = '', content = '<w:p/>') => `<w:tc><w:tcPr>${mar}</w:tcPr>${content}</w:tc>`;
const row = (height, ...cells) => `<w:tr><w:trPr>${height}</w:trPr>${cells.join('')}</w:tr>`;
const table = (tblPr, ...rows) => `<w:tbl><w:tblPr>${tblPr}</w:tblPr><w:tblGrid/>${rows.join('')}</w:tbl>`;
const heights = xml => [...xml.matchAll(/<w:trHeight w:val="(\d+)"/g)].map(m => Number(m[1]));

test('normalizar: la altura mínima de fila suma los márgenes de celda superior e inferior', () => {
  const tcMar = '<w:tcMar><w:top w:w="60.0" w:type="dxa"/><w:bottom w:w="60.0" w:type="dxa"/></w:tcMar>';
  const xml = table('',
    row('<w:trHeight w:val="375.0" w:hRule="atLeast"/>', cell(tcMar), cell(tcMar)), // márgenes de la celda
    row('<w:trHeight w:val="300"/>', cell()), // sin hRule equivale a atLeast; márgenes del estilo por defecto
    row('<w:trHeight w:val="300" w:hRule="exact"/>', cell(tcMar)), // exacta: no cambia
    row('', cell(tcMar))) + // sin altura: no cambia
    table('<w:tblStyle w:val="Propia"/>', row('<w:trHeight w:val="300"/>', cell())) + // 20 propio + 100 heredado
    table('<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/></w:tblCellMar>', row('<w:trHeight w:val="300"/>', cell()));
  const result = normalizeDocumentXml(xml, styles);
  assert.deepEqual(heights(result.xml), [495, 500, 300, 420, 300]);
  assert.deepEqual(result.applied, { staticToc: 0, rowHeights: 3 });
});

test('normalizar: una tabla anidada no altera los márgenes de la fila exterior', () => {
  const inner = table('', row('<w:trHeight w:val="200"/>', cell('<w:tcMar><w:top w:w="500" w:type="dxa"/><w:bottom w:w="500" w:type="dxa"/></w:tcMar>')));
  const xml = table('<w:tblCellMar><w:top w:w="10" w:type="dxa"/><w:bottom w:w="10" w:type="dxa"/></w:tblCellMar>',
    row('<w:trHeight w:val="300"/>', cell('', inner + '<w:p/>')));
  assert.deepEqual(heights(normalizeDocumentXml(xml).xml), [320, 1200]);
});

test('normalizar: el sintético de Google Docs recibe ambas reglas y conserva el resto del paquete', async () => {
  const zip = await JSZip.loadAsync(await readFile(new URL('./fixtures/18-estilo-google-docs-sintetico.docx', import.meta.url)));
  const before = await zip.file('word/styles.xml').async('string');
  assert.deepEqual(await normalizeDocx(zip), { staticToc: 1, rowHeights: 4 });
  assert.equal(await zip.file('word/styles.xml').async('string'), before);
  const xml = await zip.file('word/document.xml').async('string');
  assert.equal(fieldMarkers(xml), 0);
  assert.deepEqual(heights(xml), [495, 495, 495, 495]);
});
