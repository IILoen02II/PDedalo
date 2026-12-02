// Documentos SINTÉTICOS mínimos. No son muestras reales de Word/LibreOffice.
const JSZip = require('../lib/jszip/vendor.js');
const { deflateSync } = require('node:zlib');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
function loadPdfLib() {
  const context = { Uint8Array, ArrayBuffer, setTimeout };
  runInNewContext(readFileSync(require.resolve('../lib/pdf-lib/vendor.js'), 'utf8'), context);
  return context.PDFLib;
}
function syntheticPng() {
  function chunk(type, data) {
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const b of body) {
      crc ^= b;
      for (let k = 0; k < 8; k++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
    length.writeUInt32BE(data.length); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, body, checksum]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(64, 0); header.writeUInt32BE(64, 4); header[8] = 8; header[9] = 2;
  const raw = Buffer.alloc(64 * (1 + 64 * 3));
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const i = y * 193 + 1 + x * 3, blue = ((x >> 3) + (y >> 3)) % 2 === 0;
    raw[i] = blue ? 35 : 240; raw[i + 1] = blue ? 90 : 175; raw[i + 2] = blue ? 200 : 40;
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = entries => `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries}</Relationships>`;
const relationship = (id, kind, target, extra = '') => `<Relationship Id="${id}" Type="${R}/${kind}" Target="${target}" ${extra}/>`;
const p = text => `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
function section(width = 11906, height = 16838, more = '') {
  return `<w:sectPr>${more}<w:pgSz w:w="${width}" w:h="${height}"${width > height ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="400" w:footer="400"/></w:sectPr>`;
}
function makeZip(body = p('Documento sintético: á é í ó ú, ñ y Ñ.'), size = section(), extra = {}) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`);
  zip.file('_rels/.rels', rels(relationship('rId1', 'officeDocument', 'word/document.xml')));
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}${size}</w:body></w:document>`);
  for (const [name, value] of Object.entries(extra)) zip.file(name, value);
  return zip;
}
module.exports = { JSZip, W, R, p, section, pageBreak, rels, relationship, makeZip, syntheticPng, loadPdfLib };
