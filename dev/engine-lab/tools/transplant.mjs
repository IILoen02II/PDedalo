// Injerta el cuerpo de un DOCX (sintético) en otro DOCX (donante) para aislar qué parte cambia la maquetación.
// Uso: node transplant.mjs <donante.docx> <cuerpo.docx> <salida.docx> [parte-a-conservar-del-cuerpo...]
//   Las partes listadas (p. ej. word/styles.xml) se toman del cuerpo en lugar del donante.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { JSZip } = createRequire(import.meta.url)('../../../tools/fixture-utils.cjs');
const [donorFile, bodyFile, output, ...keep] = process.argv.slice(2);
const donor = await JSZip.loadAsync(await readFile(donorFile));
const source = await JSZip.loadAsync(await readFile(bodyFile));
const donorXml = await donor.file('word/document.xml').async('string');
const sourceXml = await source.file('word/document.xml').async('string');
const inner = xml => xml.slice(xml.indexOf('<w:body>') + 8, xml.lastIndexOf('</w:body>'));
const body = inner(sourceXml);
donor.file('word/document.xml', donorXml.replace(inner(donorXml), body));
for (const part of keep) {
  const file = source.file(part);
  if (file) donor.file(part, await file.async('uint8array'));
  else donor.remove(part);
}
await writeFile(output, await donor.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log(JSON.stringify({ output, keep }));
